import "server-only";

import { and, eq } from "drizzle-orm";
import { db, integrations, users } from "@/db";
import { sendTelegramLeadAlert } from "@/lib/integrations/telegram";
import { sendCompanyEmail } from "@/lib/integrations/email";

export type ContactedLead = { name: string; platform: string; score: number; postUrl: string; email?: string | null };

async function ownerChannels(userId: number) {
  const rows = await db.select().from(integrations).where(and(eq(integrations.userId, userId), eq(integrations.enabled, true)));
  const telegram = rows.find((r) => r.provider === "telegram");
  const email = rows.find((r) => r.provider === "resend" || r.provider === "sendgrid");
  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  return { telegram, email, ownerEmail: user?.email ?? null };
}

/** Sends a plain text update to the owner (Telegram first, else email). Best-effort. */
export async function notifyOwnerText(userId: number, text: string): Promise<void> {
  try {
    const { telegram, email, ownerEmail } = await ownerChannels(userId);
    const tg = telegram?.config as { botToken?: string; chatId?: string } | undefined;
    if (tg?.botToken && tg?.chatId) {
      await fetch(`https://api.telegram.org/bot${tg.botToken}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: tg.chatId, text, parse_mode: "HTML" }),
        signal: AbortSignal.timeout(8_000),
      }).catch(() => {});
      return;
    }
    const emailCfg = email?.config as { apiKey?: string; fromName?: string; fromEmail?: string } | undefined;
    if (email && emailCfg?.apiKey && ownerEmail) {
      await sendCompanyEmail({
        to: ownerEmail,
        subject: "Velosig update",
        body: text,
        provider: email.provider as "resend" | "sendgrid",
        apiKey: emailCfg.apiKey,
        fromName: emailCfg.fromName || "Velosig",
        fromEmail: emailCfg.fromEmail,
      }).catch(() => {});
    }
  } catch {
    // best-effort only
  }
}

/** Rich alert to the owner when a lead becomes "contacted" (Telegram first, else email). */
export async function notifyOwnerContacted(userId: number, lead: ContactedLead, businessName: string): Promise<void> {
  try {
    const { telegram, email, ownerEmail } = await ownerChannels(userId);
    const tg = telegram?.config as { botToken?: string; chatId?: string } | undefined;
    if (tg?.botToken && tg?.chatId) {
      await sendTelegramLeadAlert(tg.botToken, tg.chatId, {
        personName: lead.name,
        username: null,
        platform: lead.platform,
        score: lead.score,
        intentScore: lead.score,
        fitScore: lead.score,
        reason: "Status changed to “contacted” via the assistant.",
        postUrl: lead.postUrl,
        postExcerpt: null,
        email: lead.email ?? null,
        replyDraft: null,
        businessName,
      }).catch(() => {});
      return;
    }
    const emailCfg = email?.config as { apiKey?: string; fromName?: string; fromEmail?: string } | undefined;
    if (email && emailCfg?.apiKey && ownerEmail) {
      await sendCompanyEmail({
        to: ownerEmail,
        subject: `Lead contacted: ${lead.name} (${lead.score}/100)`,
        body: `${lead.name} — ${businessName}\nStatus: contacted\nPlatform: ${lead.platform}\nScore: ${lead.score}/100\n${lead.postUrl}`,
        provider: email.provider as "resend" | "sendgrid",
        apiKey: emailCfg.apiKey,
        fromName: emailCfg.fromName || "Velosig",
        fromEmail: emailCfg.fromEmail,
      }).catch(() => {});
    }
  } catch {
    // best-effort only
  }
}
