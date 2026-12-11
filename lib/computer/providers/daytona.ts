import "server-only";

import { ComputerError, type ComputerAction, type ComputerInfo, type ComputerState, type ComputerProvider, type ScreenshotResult } from "./types";

export const DAYTONA_NAME = "daytona";

function baseUrl() {
  return (process.env.DAYTONA_API_URL || "https://api.daytona.io").replace(/\/+$/, "");
}

function apiKey() {
  const key = process.env.DAYTONA_API_KEY;
  if (!key) throw new ComputerError("DAYTONA_API_KEY missing", 500, "Daytona computer provider is not configured.");
  return key;
}

function userMessageFor(status: number, detail: string) {
  if (status === 402) return "Your Daytona sandbox couldn't start: out of credits or at the plan limit.";
  if (status === 403) return "The Daytona API key is invalid or lacks sandbox permissions.";
  if (status === 404) return "Your Daytona sandbox was not found.";
  if (status >= 500 || status === 0) return "The Daytona service is unavailable right now. Please try again in a minute.";
  return detail ? `Daytona: ${detail}` : "The Daytona request failed.";
}

async function daytonaFetch<T>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST", timeoutMs = 60_000): Promise<T> {
  const url = `${baseUrl()}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { authorization: `Bearer ${apiKey()}`, "content-type": "application/json" },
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
    throw new ComputerError(`Daytona ${path} → ${res.status} ${detail}`, res.status, userMessageFor(res.status, detail));
  }
  return data as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class DaytonaProvider implements ComputerProvider {
  readonly name = DAYTONA_NAME;

  configured() {
    return !!process.env.DAYTONA_API_KEY;
  }

  async getOrStartComputer(userId: string | number, { waitMs = 120_000 }: { waitMs?: number } = {}): Promise<ComputerInfo> {
    const target = process.env.DAYTONA_TARGET || "default";
    const image = process.env.DAYTONA_IMAGE || "browserless/chrome:1.63";
    const sandbox = await daytonaFetch<{ id: string; state?: string }>("/sandboxes", {
      name: `scout-${userId}`,
      target,
      image,
      env: { SCOUT_USER_ID: String(userId) },
    });
    const id = sandbox.id;
    const deadline = Date.now() + waitMs;
    let state: ComputerState = sandbox.state ?? "creating";
    while (state !== "running" && Date.now() < deadline) {
      const info = await daytonaFetch<{ state?: string }>(`/sandboxes/${encodeURIComponent(id)}`);
      state = (info.state ?? state) as ComputerState;
      if (state === "error" || state === "stopped") throw new ComputerError("Daytona sandbox failed to start", 500, "Your Daytona sandbox failed to start. Please try again.");
      await sleep(2_000);
    }
    if (state !== "running") throw new ComputerError("Daytona sandbox did not start in time", 504, "Your Daytona sandbox is taking too long to start. Please try again.");
    return { id, state };
  }

  async getState(id: string): Promise<ComputerState> {
    const info = await daytonaFetch<{ state?: string }>(`/sandboxes/${encodeURIComponent(id)}`);
    return (info.state ?? "running") as ComputerState;
  }

  async stop(id: string): Promise<void> {
    await daytonaFetch(`/sandboxes/${encodeURIComponent(id)}`, undefined, "DELETE");
  }

  async disconnect(id: string): Promise<void> {
    void id;
    return;
  }

  async getPreviewUrl(id: string, viewOnly: boolean, _opts?: { fresh?: boolean }): Promise<string> {
    void id;
    void viewOnly;
    void _opts;
    const info = await daytonaFetch<{ vncUrl?: string; connectUrl?: string; url?: string }>(`/sandboxes/${encodeURIComponent(id)}`);
    const url = info.vncUrl ?? info.connectUrl ?? info.url;
    if (!url) throw new ComputerError("No preview url", 502, userMessageFor(502, ""));
    return url;
  }

  async act<T = Record<string, unknown>>(id: string, action: ComputerAction): Promise<T> {
    void id;
    if (action.type === "exec") {
      const r = await daytonaFetch<{ exitCode?: number; output?: string }>(`/sandboxes/${encodeURIComponent(id)}/exec`, {
        command: `export DISPLAY=\${DISPLAY:-:0}; ${action.command}`,
      });
      return { exitCode: r.exitCode ?? 0, output: String(r.output ?? "") } as T;
    }
    const r = await daytonaFetch<{ ok?: boolean }>(`/sandboxes/${encodeURIComponent(id)}/desktop`, { action });
    return (r as unknown) as T;
  }

  async screenshot(id: string): Promise<ScreenshotResult> {
    const r = await daytonaFetch<{ image?: string; mime?: string }>(`/sandboxes/${encodeURIComponent(id)}/screenshot`);
    if (!r.image) throw new ComputerError("Screenshot returned no image", 502, userMessageFor(502, ""));
    return { image: r.image, mime: r.mime || "image/png" };
  }

  async exec(id: string, command: string, timeout = 20): Promise<{ exitCode: number; output: string }> {
    return this.act<{ exitCode: number; output: string }>(id, { type: "exec", command, timeout });
  }
}
