import "server-only";

import { after } from "next/server";
import { cloudhikeConfig } from "@/lib/jobs/runner";
import { updateTask } from "@/lib/agent/tasks";

/**
 * Hands a queued task to CloudHike Jobs (production) or to the in-process runner (dev), mirroring the
 * lead-run dispatcher. The worker finalizes the task; a stale sweep cleans up lost workers.
 */
export async function dispatchAgentTask(taskId: string): Promise<"local" | "cloudhike"> {
  const cloud = process.env.NODE_ENV === "production" ? cloudhikeConfig() : null;

  if (cloud) {
    try {
      const res = await fetch(`${cloud.apiUrl}/runs`, {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
        headers: { "content-type": "application/json", "x-api-key": cloud.apiKey },
        body: JSON.stringify({
          url: `${cloud.appUrl}/api/jobs/agent-task`,
          method: "POST",
          body: { taskId },
          timeoutSeconds: 300,
          retries: 0,
          callbackUrl: null,
        }),
      });
      if (!res.ok) throw new Error(`CloudHike answered ${res.status}`);
      const job = (await res.json()) as { id?: string };
      if (job.id) await updateTask(taskId, { jobRunId: job.id });
      return "cloudhike";
    } catch (err) {
      console.error("[agent-task] CloudHike dispatch failed, running locally:", err);
    }
  }

  after(async () => {
    const { runAgentTask } = await import("@/lib/agent/run-task");
    await runAgentTask(taskId).catch((err) => console.error("[agent-task] local run crashed:", err));
  });
  return "local";
}
