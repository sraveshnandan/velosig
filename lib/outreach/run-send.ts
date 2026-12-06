import "server-only";

import { db, outreachLogs } from "@/db";
import { notifyOwnerText } from "@/lib/ai/assistant/notify";
import { sendXMessage } from "@/lib/outreach/x-send";
import type { OutreachItem } from "@/db";
import {
  DAILY_SEND_CAP,
  claimForSend,
  expireStaleSends,
  finishSend,
  markLeadContacted,
  nextQueued,
  sentToday,
} from "@/lib/outreach/queue";
import { dispatchOutreachSend } from "@/lib/outreach/dispatch";

/** Sends one item, then chains to the next approved item for the same user. */
export async function runOutreachSend(itemId: string): Promise<{ status: string; sent: number }> {
  await expireStaleSends().catch(() => {});

  const deadline = Date.now() + 4 * 60_000;
  let current: string | null = itemId;
  let sent = 0;
  let last = "skipped";

  // One computer, one send at a time: process a small batch sequentially inside this job.
  for (let i = 0; i < 8 && current && Date.now() < deadline; i++) {
    const item = await claimForSend(current);
    if (!item) break;

    last = await sendOne(item);
    if (last === "sent") sent++;

    if (last === "capped") break;
    const next = await nextQueued(item.userId).catch(() => null);
    current = next?.id ?? null;
  }

  // More approved items than one job should handle → hand the rest to a fresh run.
  if (current) void dispatchOutreachSend(current, { inline: true });

  return { status: last, sent };
}

async function sendOne(item: OutreachItem): Promise<string> {
  try {
    const sentSoFar = await sentToday(item.userId);
    if (sentSoFar >= DAILY_SEND_CAP) {
      await finishSend(item.id, "queued", { error: null });
      await notifyOwnerText(item.userId, `⏸️ Daily X DM cap reached (${DAILY_SEND_CAP}/day). @${item.targetHandle} is still queued — approve again tomorrow.`);
      return "capped";
    }

    const result =
      item.channel === "x" ? await sendXMessage(item.userId, item.targetHandle, item.message) : { ok: false, error: `Unsupported channel: ${item.channel}` };

    if (result.ok) {
      await finishSend(item.id, "sent");
      if (item.leadId) {
        await db
          .insert(outreachLogs)
          .values({
            leadId: item.leadId,
            channel: "x_dm",
            status: "sent",
            body: item.message,
            recipient: `@${item.targetHandle}`,
            sentAt: new Date(),
          })
          .catch(() => {});
      }
      await markLeadContacted(item.leadId);
      return "sent";
    }

    if (result.needsLogin) {
      await finishSend(item.id, "blocked", { error: result.error ?? "Sign in to X on the cloud computer." });
      await notifyOwnerText(
        item.userId,
        `🔐 Sign in to X to finish your DMs.\n\n@${item.targetHandle} is waiting.${result.previewUrl ? `\n\nOpen the computer and sign in:\n${result.previewUrl}` : ""}`
      );
      return "blocked";
    }

    await finishSend(item.id, "failed", { error: result.error });
    return "failed";
  } catch (err) {
    const message = (err as Error).message || "The send failed.";
    await finishSend(item.id, "failed", { error: message }).catch(() => {});
    await notifyOwnerText(item.userId, `⚠️ X DM to @${item.targetHandle} failed.\n\n${message.slice(0, 300)}`);
    return "failed";
  }
}
