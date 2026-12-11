import "server-only";

import { ComputerError, type ComputerAction, type ComputerInfo, type ComputerState, type ComputerProvider, type ScreenshotResult } from "./types";

/**
 * CloudHike.dev Cloud Computer API (https://cloudhike.dev/docs/md/computers). Server-only:
 * COMPUTERS_API_KEY never reaches the browser — the browser only ever gets preview URLs.
 *
 * Each user gets ONE computer (userId = our users.id), so Chrome sign-ins persist between runs.
 */

export const SCREEN = { width: 1280, height: 800 } as const;

export const CLOUDHIKE_NAME = "cloudhike";

function config() {
  const url = process.env.COMPUTERS_API_URL;
  const key = process.env.COMPUTERS_API_KEY;
  if (!url || !key) {
    throw new ComputerError("COMPUTERS_API_URL / COMPUTERS_API_KEY missing", 500, "The cloud computer service is not configured.");
  }
  return { url: url.replace(/\/+$/, ""), key };
}

function userMessageFor(status: number, detail: string) {
  if (status === 402)
    return "Your cloud computer couldn't start: the account is out of credits, at its spend cap, or past this month's computer allowance.";
  if (status === 403) return "Your cloud computer couldn't start: the project already has as many computers as its plan allows.";
  if (status === 404) return "Your cloud computer was not found. Please try again.";
  if (status === 401) return "The cloud computer service rejected the API key.";
  if (status >= 500 || status === 0) return "The cloud computer service is unavailable right now. Please try again in a minute.";
  return detail ? `Cloud computer: ${detail}` : "The cloud computer request failed.";
}

async function api<T>(path: string, body?: unknown, timeoutMs = 60_000): Promise<T> {
  const { url, key } = config();
  let res: Response;
  try {
    res = await fetch(`${url}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new ComputerError(`Network error on ${path}: ${(err as Error).message}`, 0, userMessageFor(0, ""));
  }
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } } & Record<string, unknown>;
  if (!res.ok) {
    const detail = String(data?.error?.message ?? "").slice(0, 200);
    throw new ComputerError(`CloudHike ${path} → ${res.status} ${detail}`, res.status, userMessageFor(res.status, detail));
  }
  return data as T;
}

function toInfo(data: Record<string, unknown>): ComputerInfo {
  const c = (data.computer && typeof data.computer === "object" ? data.computer : data) as { id?: unknown; state?: unknown; status?: unknown };
  if (!c.id) throw new ComputerError("CloudHike returned no computer id", 502, userMessageFor(502, ""));
  return { id: String(c.id), state: String(c.state ?? c.status ?? "creating") };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class CloudHikeProvider implements ComputerProvider {
  readonly name = CLOUDHIKE_NAME;

  configured() {
    return !!(process.env.COMPUTERS_API_URL && process.env.COMPUTERS_API_KEY);
  }

  async getOrStartComputer(userId: string | number, { waitMs = 120_000 }: { waitMs?: number } = {}): Promise<ComputerInfo> {
    const info = toInfo(await api<Record<string, unknown>>("/computers", { userId: String(userId), size: "basic" }, 90_000));
    const deadline = Date.now() + waitMs;
    let state = info.state;
    while (state !== "running" && Date.now() < deadline) {
      if (state === "error") throw new ComputerError("Computer is in error state", 500, "Your cloud computer failed to start. Please try again.");
      if (state === "stopped" || state === "archived") {
        await api(`/computers/${enc(info.id)}/start`, {}, 60_000).catch(() => {});
      }
      await sleep(2_000);
      state = await this.getState(info.id).catch(() => state);
    }
    if (state !== "running") throw new ComputerError("Computer did not start in time", 504, "Your cloud computer is taking too long to start. Please try again.");
    return { id: info.id, state };
  }

  async getState(id: string): Promise<ComputerState> {
    return toInfo(await api<Record<string, unknown>>(`/computers/${enc(id)}`, undefined, 15_000)).state;
  }

  async stop(id: string): Promise<void> {
    await api(`/computers/${enc(id)}/stop`, {});
  }

  async disconnect(id: string): Promise<void> {
    await api(`/computers/${enc(id)}/disconnect`, {});
  }

  async getPreviewUrl(id: string, viewOnly: boolean, { fresh = false }: { fresh?: boolean } = {}): Promise<string> {
    void fresh;
    const { url } = await api<{ url: string }>(`/computers/${enc(id)}/preview`, { viewOnly }, 30_000);
    if (!url) throw new ComputerError("No preview url", 502, userMessageFor(502, ""));
    return url;
  }

  async act<T = Record<string, unknown>>(id: string, action: ComputerAction): Promise<T> {
    const timeout = action.type === "exec" ? ((action.timeout ?? 30) + 15) * 1000 : 45_000;
    return api<T>(`/computers/${enc(id)}/actions`, action, timeout);
  }

  async screenshot(id: string): Promise<ScreenshotResult> {
    const r = await this.act<{ image?: string; mime?: string }>(id, { type: "screenshot" });
    if (!r.image) throw new ComputerError("Screenshot returned no image", 502, userMessageFor(502, ""));
    return { image: r.image, mime: r.mime || "image/png" };
  }

  async exec(id: string, command: string, timeout = 20): Promise<{ exitCode: number; output: string }> {
    const r = await this.act<{ exitCode?: number; output?: string }>(id, {
      type: "exec",
      command: `export DISPLAY=\${DISPLAY:-:0}; ${command}`,
      timeout,
    });
    return { exitCode: r.exitCode ?? 0, output: String(r.output ?? "") };
  }
}

function enc(id: string) {
  return encodeURIComponent(id);
}
