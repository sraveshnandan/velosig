import "server-only";

import { after } from "next/server";
import { appwriteJobsConfig, dispatchAppwriteJob } from "@/lib/jobs/runner";
import { updateTask } from "@/lib/agent/tasks";

/**
 * Hands a queued task to Appwrite Functions (production) or to the in-process runner (dev), mirroring the
 * lead-run dispatcher. The worker finalizes the task; a stale sweep cleans up lost workers.
 */
export async function dispatchAgentTask(taskId: string): Promise<"local" | "appwrite"> {
  const cfg = process.env.NODE_ENV === "production" ? appwriteJobsConfig() : null;

  if (cfg) {
    try {
      const executionId = await dispatchAppwriteJob("/api/jobs/agent-task", { taskId });
      await updateTask(taskId, { jobRunId: executionId });
      return "appwrite";
    } catch (err) {
      console.error("[agent-task] Appwrite dispatch failed, running locally:", err);
    }
  }

  after(async () => {
    const { runAgentTask } = await import("@/lib/agent/run-task");
    await runAgentTask(taskId).catch((err) => console.error("[agent-task] local run crashed:", err));
  });
  return "local";
}
