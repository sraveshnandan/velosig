import "server-only";

import { ComputerError, type ComputerAction, type ComputerInfo, type ComputerState, type ComputerProvider, type ScreenshotResult } from "./types";

export const E2B_NAME = "e2b";

const DEFAULT_TEMPLATE = "e2b-desktop";

function baseUrl() {
  return (process.env.E2B_BASE_URL || "https://api.e2b.com").replace(/\/+$/, "");
}

function apiKey() {
  const key = process.env.E2B_API_KEY;
  if (!key) throw new ComputerError("E2B_API_KEY missing", 500, "E2B computer provider is not configured.");
  return key;
}

function userMessageFor(status: number, detail: string) {
  if (status === 402) return "Your E2B sandbox couldn't start: out of credits or at the plan limit.";
  if (status === 403) return "The E2B API key is invalid or lacks sandbox permissions.";
  if (status === 404) return "Your E2B sandbox was not found.";
  if (status >= 500 || status === 0) return "The E2B service is unavailable right now. Please try again in a minute.";
  return detail ? `E2B: ${detail}` : "The E2B request failed.";
}

async function e2bFetch<T>(path: string, body?: unknown, timeoutMs = 60_000): Promise<T> {
  const url = `${baseUrl()}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        authorization: `Bearer ${apiKey()}`,
        "content-type": "application/json",
        "x-e2b-api-key": apiKey(),
      },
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
    throw new ComputerError(`E2B ${path} → ${res.status} ${detail}`, res.status, userMessageFor(res.status, detail));
  }
  return data as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class E2BProvider implements ComputerProvider {
  readonly name = E2B_NAME;

  configured() {
    return !!process.env.E2B_API_KEY;
  }

  async getOrStartComputer(userId: string | number, { waitMs = 120_000 }: { waitMs?: number } = {}): Promise<ComputerInfo> {
    const template = process.env.E2B_TEMPLATE_ID || DEFAULT_TEMPLATE;
    const sandbox = await e2bFetch<{ sandboxId: string; templateId?: string }>(`/v2/sandboxes`, {
      templateId: template,
      metadata: { scoutUserId: String(userId) },
    });
    const id = sandbox.sandboxId;
    const deadline = Date.now() + waitMs;
    let state: ComputerState = "creating";
    while (state !== "running" && Date.now() < deadline) {
      const info = await e2bFetch<{ state?: string }>(`/v2/sandboxes/${encodeURIComponent(id)}`);
      state = (info.state ?? "creating") as ComputerState;
      if (state === "error" || state === "closed") throw new ComputerError("E2B sandbox failed to start", 500, "Your E2B sandbox failed to start. Please try again.");
      await sleep(2_000);
    }
    if (state !== "running") throw new ComputerError("E2B sandbox did not start in time", 504, "Your E2B sandbox is taking too long to start. Please try again.");
    return { id, state };
  }

  async getState(id: string): Promise<ComputerState> {
    const info = await e2bFetch<{ state?: string }>(`/v2/sandboxes/${encodeURIComponent(id)}`);
    return (info.state ?? "running") as ComputerState;
  }

  async stop(id: string): Promise<void> {
    await e2bFetch(`/v2/sandboxes/${encodeURIComponent(id)}/terminate`, {});
  }

  async disconnect(id: string): Promise<void> {
    void id;
    // E2B sandboxes are stateless per session; no persistent preview to close.
    return;
  }

  async getPreviewUrl(id: string, viewOnly: boolean, _opts?: { fresh?: boolean }): Promise<string> {
    void id;
    void viewOnly;
    void _opts;
    const info = await e2bFetch<{ vncUrl?: string; connectUrl?: string }>(`/v2/sandboxes/${encodeURIComponent(id)}`);
    const url = info.vncUrl ?? info.connectUrl;
    if (!url) throw new ComputerError("No preview url", 502, userMessageFor(502, ""));
    return url;
  }

  async act<T = Record<string, unknown>>(id: string, action: ComputerAction): Promise<T> {
    void id;
    if (action.type === "exec") {
      const r = await e2bFetch<{ exitCode?: number; output?: string }>(`/v2/sandboxes/${encodeURIComponent(id)}/commands`, {
        command: `export DISPLAY=\${DISPLAY:-:0}; ${action.command}`,
        timeout: ((action.timeout ?? 30) + 15) * 1000,
      });
      return { exitCode: r.exitCode ?? 0, output: String(r.output ?? "") } as T;
    }
    const r = await e2bFetch<{ ok?: boolean }>(`/v2/sandboxes/${encodeURIComponent(id)}/desktop`, { action });
    return (r as unknown) as T;
  }

  async screenshot(id: string): Promise<ScreenshotResult> {
    const r = await e2bFetch<{ image?: string; mime?: string }>(`/v2/sandboxes/${encodeURIComponent(id)}/screenshot`);
    if (!r.image) throw new ComputerError("Screenshot returned no image", 502, userMessageFor(502, ""));
    return { image: r.image, mime: r.mime || "image/png" };
  }

  async exec(id: string, command: string, timeout = 20): Promise<{ exitCode: number; output: string }> {
    return this.act<{ exitCode: number; output: string }>(id, { type: "exec", command, timeout });
  }
}
