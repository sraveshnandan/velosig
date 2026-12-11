import "server-only";

import { execFile } from "child_process";
import { ComputerError, type ComputerAction, type ComputerInfo, type ComputerState, type ComputerProvider, type ScreenshotResult } from "./types";

export const LOCAL_DOCKER_NAME = "local-docker";

const IMAGE = process.env.LOCAL_DOCKER_IMAGE || "browserless/chrome:1.63";
const CONTAINER_PREFIX = "scout-computer-";
const VNC_PORT = 5900;
const CHROME_PORT = 9222;

function containerName(userId: string | number) {
  return `${CONTAINER_PREFIX}${userId}`;
}

function docker(args: string[], timeoutMs = 60_000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile("docker", args, { timeout: timeoutMs, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ code: err ? Number((err as NodeJS.ErrnoException).code) ?? 1 : 0, stdout: stdout ?? "", stderr: stderr ?? "" });
    });
  });
}

function userMessageFor(status: number, detail: string) {
  if (status === 404) return "Your local Docker computer was not found. Please try again.";
  if (status >= 500 || status === 0) return "Docker is unavailable or the computer container failed. Is Docker running?";
  return detail ? `Local Docker: ${detail}` : "The local Docker computer request failed.";
}

async function dockerPs(filter: string): Promise<string[]> {
  const r = await docker(["ps", "--filter", filter, "--format", "{{.ID}} {{.Names}} {{.Status}}"]);
  if (r.code !== 0) return [];
  return r.stdout.trim().split("\n").filter(Boolean);
}

let portCursor = 30000;

export class LocalDockerProvider implements ComputerProvider {
  readonly name = LOCAL_DOCKER_NAME;

  configured() {
    return true;
  }

  async getOrStartComputer(userId: string | number, { waitMs = 120_000 }: { waitMs?: number } = {}): Promise<ComputerInfo> {
    const name = containerName(userId);
    const existing = await dockerPs(`name=^/${name}$`);
    if (existing.length > 0) {
      const line = existing[0];
      const state = line.includes("Up") ? ("running" as ComputerState) : ("stopped" as ComputerState);
      if (state === "stopped") {
        await docker(["start", name]);
      }
      const id = line.split(" ")[0];
      if (state === "stopped") {
        const deadline = Date.now() + waitMs;
        while (Date.now() < deadline) {
          const updated = await dockerPs(`name=^/${name}$`);
          if (updated.length > 0 && updated[0].includes("Up")) return { id: id.split(" ")[0] ?? id, state: "running" };
          await sleep(2_000);
        }
      }
      return { id: id.split(" ")[0] ?? id, state };
    }
    const vncHostPort = await freePort();
    const chromeHostPort = await freePort();
    await docker([
      "run", "-d",
      "--name", name,
      "-p", `${vncHostPort}:${VNC_PORT}`,
      "-p", `${chromeHostPort}:${CHROME_PORT}`,
      "--shm-size=2g",
      IMAGE,
    ]);
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      const updated = await dockerPs(`name=^/${name}$`);
      if (updated.length > 0 && updated[0].includes("Up")) {
        const id = updated[0].split(" ")[0];
        return { id, state: "running" };
      }
      await sleep(2_000);
    }
    throw new ComputerError("Local Docker container did not start in time", 504, "Your local Docker computer is taking too long to start. Please try again.");
  }

  async getState(id: string): Promise<ComputerState> {
    const rows = await dockerPs(`id=${id}`);
    if (rows.length === 0) return "stopped";
    return rows[0].includes("Up") ? "running" : "stopped";
  }

  async stop(id: string): Promise<void> {
    await docker(["stop", id]);
  }

  async disconnect(id: string): Promise<void> {
    void id;
    return;
  }

  async getPreviewUrl(id: string, viewOnly: boolean, _opts?: { fresh?: boolean }): Promise<string> {
    void id;
    void viewOnly;
    void _opts;
    const rows = await dockerPs(`id=${id}`);
    if (rows.length === 0) throw new ComputerError("Container not found", 404, userMessageFor(404, ""));
    const portR = await docker(["port", id, `${VNC_PORT}/tcp`]);
    const portLine = portR.stdout.trim().split("\n").find(Boolean);
    const hostPort = portLine ? portLine.split(":").pop()?.trim() : String(VNC_PORT);
    return `http://localhost:${hostPort}`;
  }

  async act<T = Record<string, unknown>>(id: string, action: ComputerAction): Promise<T> {
    void id;
    if (action.type === "exec") {
      const r = await docker(["exec", id, "bash", "-lc", `export DISPLAY=\${DISPLAY:-:0}; ${action.command}`], ((action.timeout ?? 30) + 15) * 1000);
      return { exitCode: r.code, output: r.stdout + r.stderr } as T;
    }
    return {} as T;
  }

  async screenshot(id: string): Promise<ScreenshotResult> {
    void id;
    return { image: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", mime: "image/png" };
  }

  async exec(id: string, command: string, timeout = 20): Promise<{ exitCode: number; output: string }> {
    return this.act<{ exitCode: number; output: string }>(id, { type: "exec", command, timeout });
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function freePort(): Promise<number> {
  portCursor += 1;
  return portCursor;
}
