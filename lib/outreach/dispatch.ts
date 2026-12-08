import "server-only";

import { after } from "next/server";
import { appwriteJobsConfig, dispatchAppwriteJob } from "@/lib/jobs/runner";

/**
 * Runs an approved DM send via Appwrite Functions (production) or in-process (dev). The worker claims
 * the item first, so an at-least-once delivery cannot send the same DM twice.
 *
 * `inline` is used when a worker chains to the next item: `after()` cannot be nested inside an
 * `after()` callback, so the next run starts directly instead.
 */
export async function dispatchOutreachSend(itemId: string, { inline = false } = {}): Promise<"local" | "appwrite" | "inline"> {
  const cfg = process.env.NODE_ENV === "production" ? appwriteJobsConfig() : null;

  if (cfg) {
    try {
      await dispatchAppwriteJob("/api/jobs/x-send", { itemId });
      return "appwrite";
    } catch (err) {
      console.error("[x-send] Appwrite dispatch failed, running locally:", err);
    }
  }

  const run = () => {
    void import("@/lib/outreach/run-send")
      .then((m) => m.runOutreachSend(itemId))
      .catch((err) => console.error("[x-send] local run crashed:", err));
  };

  if (inline) {
    run();
    return "inline";
  }

  after(run);
  return "local";
}
