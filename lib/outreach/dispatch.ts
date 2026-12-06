import "server-only";

import { after } from "next/server";
import { cloudhikeConfig } from "@/lib/jobs/runner";

/**
 * Runs an approved DM send on CloudHike Jobs (production) or in-process (dev). The worker claims
 * the item first, so an at-least-once delivery cannot send the same DM twice.
 *
 * `inline` is used when a worker chains to the next item: `after()` cannot be nested inside an
 * `after()` callback, so the next run starts directly instead.
 */
export async function dispatchOutreachSend(itemId: string, { inline = false } = {}): Promise<"local" | "cloudhike" | "inline"> {
  const cloud = process.env.NODE_ENV === "production" ? cloudhikeConfig() : null;

  if (cloud) {
    try {
      const res = await fetch(`${cloud.apiUrl}/runs`, {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
        headers: { "content-type": "application/json", "x-api-key": cloud.apiKey },
        body: JSON.stringify({
          url: `${cloud.appUrl}/api/jobs/x-send`,
          method: "POST",
          body: { itemId },
          timeoutSeconds: 300,
          retries: 0,
          callbackUrl: null,
        }),
      });
      if (!res.ok) throw new Error(`CloudHike answered ${res.status}`);
      return "cloudhike";
    } catch (err) {
      console.error("[x-send] CloudHike dispatch failed, running locally:", err);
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
