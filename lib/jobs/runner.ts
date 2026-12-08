import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { Client, Functions } from "node-appwrite";
import { and, eq } from "drizzle-orm";
import { db, leadRuns } from "@/db";
import { runLeadAgent } from "@/lib/ai/lead-agent";

/**
 * Background runner for lead generation.
 *  - Production with Appwrite Functions configured → Appwrite executes job_dispatcher (up to 15 min)
 *    which calls /api/jobs/lead-agent.
 *  - Otherwise (local dev, or Appwrite unavailable) → runs in-process with `after()`.
 */

export function appwriteJobsConfig() {
  const endpoint = process.env.APPWRITE_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
  const projectId = process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
  const apiKey = process.env.APPWRITE_API_KEY;
  const secret = process.env.APPWRITE_JOB_SECRET;
  const appUrl = process.env.APP_URL;
  const functionId = process.env.APPWRITE_JOB_DISPATCHER_FUNCTION_ID || "job_dispatcher";

  if (!endpoint || !projectId || !apiKey || !secret || !appUrl) return null;
  try {
    const { protocol, hostname: host } = new URL(appUrl);
    if ((protocol !== "http:" && protocol !== "https:") || !host) return null;
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host === "0.0.0.0") return null;
  } catch {
    return null;
  }
  return {
    endpoint: endpoint.replace(/\/+$/, ""),
    projectId,
    apiKey,
    secret,
    functionId,
    appUrl: appUrl.replace(/\/+$/, ""),
  };
}

export async function dispatchAppwriteJob(path: string, body: unknown, webhookPath?: string): Promise<string> {
  const cfg = appwriteJobsConfig();
  if (!cfg) throw new Error("Appwrite Jobs not configured");

  const client = new Client()
    .setEndpoint(cfg.endpoint)
    .setProject(cfg.projectId)
    .setKey(cfg.apiKey);

  const functions = new Functions(client);
  const execution = await functions.createExecution({
    functionId: cfg.functionId,
    body: JSON.stringify({ path, body, ...(webhookPath ? { webhookPath } : {}) }),
    async: true,
  });

  if (!execution.$id) throw new Error("Appwrite did not return an execution id");
  return execution.$id;
}

export async function startLeadRun(runId: string): Promise<"local" | "appwrite"> {
  try {
    return await dispatchLeadRun(runId);
  } catch (error) {
    await db.update(leadRuns).set({
      status: "failed", currentStep: "Failed", thinking: null,
      error: "The lead agent could not start. Please try again.", finishedAt: new Date(),
    }).where(and(eq(leadRuns.id, runId), eq(leadRuns.status, "queued")));
    throw error;
  }
}

async function dispatchLeadRun(runId: string): Promise<"local" | "appwrite"> {
  const cfg = process.env.NODE_ENV === "production" ? appwriteJobsConfig() : null;

  if (cfg) {
    try {
      const executionId = await dispatchAppwriteJob("/api/jobs/lead-agent", { runId }, "/api/jobs/webhook");
      await db.update(leadRuns).set({ runner: "appwrite", jobRunId: executionId }).where(eq(leadRuns.id, runId));
      return "appwrite";
    } catch (err) {
      console.error("[jobs] Appwrite run could not be started, falling back to the local runner:", err);
    }
  }

  await db.update(leadRuns).set({ runner: "local", jobRunId: null }).where(eq(leadRuns.id, runId));
  // Respond now; keep running the agent in this server process after the response is sent.
  after(async () => {
    try {
      await runLeadAgent(runId);
    } catch (err) {
      console.error("[jobs] local lead run crashed:", err);
      await db.update(leadRuns).set({
        status: "failed", currentStep: "Failed", error: "The lead agent stopped unexpectedly.",
        thinking: null, needsHuman: false, finishedAt: new Date(),
      }).where(and(eq(leadRuns.id, runId), eq(leadRuns.status, "running")));
    }
  });
  return "local";
}

/** Verifies `x-velosig-signature: t=<unix>,v1=<hex>` (HMAC-SHA256 of `${t}.${rawBody}`), max 5 minutes old. */
export function verifyJobSignature(rawBody: string, header: string | null) {
  const key = process.env.APPWRITE_JOB_SECRET;
  if (!key || !header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    })
  );
  const t = Number(parts.t);
  if (!Number.isFinite(t) || !t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const v1 = String(parts.v1 ?? "");
  if (!/^[0-9a-f]{64}$/i.test(v1)) return false;
  const expected = createHmac("sha256", key).update(`${t}.${rawBody}`).digest();
  const given = Buffer.from(v1, "hex");
  return expected.length === given.length && timingSafeEqual(expected, given);
}
