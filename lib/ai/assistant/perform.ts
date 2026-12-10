import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { businesses, db, integrations, leads, outreachLogs, pipelines, users } from "@/db";
import { sendCompanyEmail } from "@/lib/integrations/email";
import { sendTelegramLeadAlert } from "@/lib/integrations/telegram";
import { resolveOutreachEmail } from "@/lib/pipelines/template";
import { runAssistantTool } from "@/lib/ai/assistant/tools";
import { notifyOwnerContacted } from "@/lib/ai/assistant/notify";

export type ActionResult = { success: boolean; message?: string; error?: string };

/** Tool name → action name, for the "propose then confirm" tools. */
export const PROPOSAL_ACTIONS: Record<string, string> = {
  propose_forward_lead_status: "forward_lead_status",
  propose_send_outreach_email: "send_outreach_email",
  propose_send_custom_email: "send_custom_email",
  propose_run_follow_ups: "run_follow_ups",
};

export function isProposalTool(name: string): boolean {
  return name in PROPOSAL_ACTIONS;
}

const RECORD_ACTIONS = new Set(["create_lead", "update_lead", "add_lead_note", "set_lead_tags", "set_lead_status", "bulk_set_lead_status"]);
const forwardSchema = z.object({ leadId: z.string().uuid(), channel: z.enum(["telegram", "email"]) });
const emailSchema = z.object({ leadId: z.string().uuid() });
const customEmailSchema = z.object({
  to: z.string().trim().email().optional(),
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(10_000),
});
const dripSchema = z.object({ businessId: z.string().uuid() });

/**
 * Performs a (previously proposed) action with ownership checks. Shared by the chat confirm flow and
 * by autonomous background tasks, so both paths behave identically.
 */
export async function performAssistantAction(userId: number, action: string, params: Record<string, unknown>): Promise<ActionResult> {
  if (RECORD_ACTIONS.has(action)) {
    const out = await runAssistantTool({ userId }, action, params as never);
    const result = out.result as { error?: unknown } | null;
    if (result && typeof result === "object" && "error" in result && result.error) return { success: false, error: String(result.error) };
    return { success: true, message: "Saved." };
  }

  if (action === "forward_lead_status") {
    const parsed = forwardSchema.safeParse(params);
    if (!parsed.success) return { success: false, error: "Invalid request." };
    const { leadId, channel } = parsed.data;
    const [lead] = await db
      .select({
        id: leads.id,
        personName: leads.personName,
        username: leads.username,
        platform: leads.platform,
        score: leads.score,
        intentScore: leads.intentScore,
        fitScore: leads.fitScore,
        status: leads.status,
        reason: leads.reason,
        email: leads.email,
        postUrl: leads.postUrl,
        postExcerpt: leads.postExcerpt,
        businessName: businesses.name,
      })
      .from(leads)
      .innerJoin(businesses, eq(businesses.id, leads.businessId))
      .where(and(eq(leads.id, leadId), eq(businesses.userId, userId)))
      .limit(1);
    if (!lead) return { success: false, error: "Lead not found." };
    const who = lead.personName ?? lead.username ?? "Lead";

    if (channel === "telegram") {
      const [itg] = await db.select().from(integrations).where(and(eq(integrations.userId, userId), eq(integrations.provider, "telegram"), eq(integrations.enabled, true))).limit(1);
      const cfg = itg?.config as { botToken?: string; chatId?: string } | undefined;
      if (!cfg?.botToken || !cfg?.chatId) return { success: false, error: "Telegram is not configured." };
      const ok = await sendTelegramLeadAlert(cfg.botToken, cfg.chatId, {
        personName: lead.personName,
        username: lead.username,
        platform: lead.platform,
        score: lead.score,
        intentScore: lead.intentScore,
        fitScore: lead.fitScore,
        reason: lead.reason,
        postUrl: lead.postUrl,
        postExcerpt: lead.postExcerpt,
        email: lead.email,
        replyDraft: null,
        businessName: lead.businessName ?? "Velosig",
      });
      return ok ? { success: true, message: "Sent to Telegram." } : { success: false, error: "Telegram rejected the message — check your Chat ID." };
    }

    const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
    const emailIntegration = (await db.select().from(integrations).where(and(eq(integrations.userId, userId), eq(integrations.enabled, true)))).find((i) => i.provider === "resend" || i.provider === "sendgrid");
    if (!emailIntegration || !owner?.email) return { success: false, error: "No email provider configured." };
    const emailCfg = emailIntegration.config as { apiKey?: string; fromName?: string; fromEmail?: string } | undefined;
    if (!emailCfg?.apiKey) return { success: false, error: "Email provider API key is missing." };
    const res = await sendCompanyEmail({
      to: owner.email,
      subject: `Lead status: ${who} (${lead.score}/100)`,
      body: [who, `${lead.platform.toUpperCase()} · score ${lead.score}/100`, `Status: ${lead.status}`, lead.reason ? `Why: ${lead.reason}` : null, lead.postUrl].filter(Boolean).join("\n"),
      provider: emailIntegration.provider as "resend" | "sendgrid",
      apiKey: emailCfg.apiKey,
      fromName: emailCfg.fromName || "Velosig",
      fromEmail: emailCfg.fromEmail,
    });
    return res.ok ? { success: true, message: `Emailed to ${owner.email}.` } : { success: false, error: res.error };
  }

  if (action === "send_outreach_email") {
    const parsed = emailSchema.safeParse(params);
    if (!parsed.success) return { success: false, error: "Invalid request." };
    const [row] = await db
      .select({ lead: leads, business: businesses })
      .from(leads)
      .innerJoin(businesses, eq(businesses.id, leads.businessId))
      .where(and(eq(leads.id, parsed.data.leadId), eq(businesses.userId, userId)))
      .limit(1);
    if (!row) return { success: false, error: "Lead not found." };
    const { lead, business } = row;
    if (!lead.email) return { success: false, error: "This lead has no email address." };

    const emailIntegration = (await db.select().from(integrations).where(and(eq(integrations.userId, userId), eq(integrations.enabled, true)))).find((i) => i.provider === "resend" || i.provider === "sendgrid");
    if (!emailIntegration) return { success: false, error: "No email provider configured." };
    const emailCfg = emailIntegration.config as { apiKey?: string; fromName?: string; fromEmail?: string; replyTo?: string } | undefined;
    if (!emailCfg?.apiKey) return { success: false, error: "Email provider API key is missing." };

    const pipeline = await db.query.pipelines.findFirst({ where: and(eq(pipelines.businessId, business.id), eq(pipelines.enabled, true)), orderBy: desc(pipelines.createdAt) });
    const content = resolveOutreachEmail(pipeline, lead, business);
    const result = await sendCompanyEmail({
      to: lead.email,
      subject: content.subject,
      body: content.body,
      provider: emailIntegration.provider as "resend" | "sendgrid",
      apiKey: emailCfg.apiKey,
      fromName: emailCfg.fromName || business.name,
      fromEmail: emailCfg.fromEmail,
      replyTo: emailCfg.replyTo,
    });
    if (!result.ok) {
      await db.insert(outreachLogs).values({ leadId: lead.id, pipelineId: pipeline?.id, channel: "email", status: "failed", subject: content.subject, body: content.body, recipient: lead.email, errorMessage: result.error });
      return { success: false, error: result.error };
    }
    await db.insert(outreachLogs).values({ leadId: lead.id, pipelineId: pipeline?.id, channel: "email", status: "sent", subject: content.subject, body: content.body, recipient: lead.email, remoteMessageId: result.messageId, sentAt: new Date() });
    await db.update(leads).set({ status: "contacted" }).where(eq(leads.id, lead.id));
    void notifyOwnerContacted(userId, { name: lead.personName ?? lead.username ?? "Lead", platform: lead.platform, score: lead.score, postUrl: lead.postUrl, email: lead.email }, business.name);
    return { success: true, message: `Emailed ${lead.email}.` };
  }

  if (action === "send_custom_email") {
    const parsed = customEmailSchema.safeParse(params);
    if (!parsed.success) return { success: false, error: "Invalid email details (recipient, subject, and body required)." };

    const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
    const to = parsed.data.to || owner?.email;
    if (!to) return { success: false, error: "Recipient email is missing." };

    const emailIntegration = (await db.select().from(integrations).where(and(eq(integrations.userId, userId), eq(integrations.enabled, true)))).find(
      (i) => i.provider === "resend" || i.provider === "sendgrid"
    );
    if (!emailIntegration) return { success: false, error: "Connect Resend or SendGrid in the Marketplace first." };
    const emailCfg = emailIntegration.config as { apiKey?: string; fromName?: string; fromEmail?: string; replyTo?: string } | undefined;
    if (!emailCfg?.apiKey) return { success: false, error: "Email provider API key is missing." };

    const res = await sendCompanyEmail({
      to,
      subject: parsed.data.subject,
      body: parsed.data.body,
      provider: emailIntegration.provider as "resend" | "sendgrid",
      apiKey: emailCfg.apiKey,
      fromName: emailCfg.fromName || "Velosig",
      fromEmail: emailCfg.fromEmail,
      replyTo: emailCfg.replyTo,
    });
    return res.ok ? { success: true, message: `Emailed ${to}.` } : { success: false, error: res.error };
  }

  if (action === "run_follow_ups") {
    const parsed = dripSchema.safeParse(params);
    if (!parsed.success) return { success: false, error: "Invalid request." };
    const [owned] = await db.select({ id: businesses.id }).from(businesses).where(and(eq(businesses.id, parsed.data.businessId), eq(businesses.userId, userId))).limit(1);
    if (!owned) return { success: false, error: "Business not found." };
    const { executePipelineDrip } = await import("@/lib/pipelines/drip");
    const result = await executePipelineDrip(parsed.data.businessId);
    if (result.errors.length && !result.sent) return { success: false, error: result.errors[0] };
    return { success: true, message: `Follow-ups run: ${result.sent} sent, ${result.skipped} skipped, ${result.failed} failed.` };
  }

  return { success: false, error: "Unknown action." };
}
