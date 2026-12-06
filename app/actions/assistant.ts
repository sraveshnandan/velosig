"use server";

import { revalidatePath } from "next/cache";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { assistantMessages, businesses, conversations, db, integrations, leads, outreachLogs, pipelines } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { sendCompanyEmail } from "@/lib/integrations/email";
import { sendTelegramLeadAlert } from "@/lib/integrations/telegram";
import { resolveOutreachEmail } from "@/lib/pipelines/template";
import { runAssistantTool } from "@/lib/ai/assistant/tools";
import { notifyOwnerContacted } from "@/lib/ai/assistant/notify";

export async function listConversationsAction(): Promise<{ conversations: { id: string; title: string; updatedAt: string }[] }> {
  const user = await getDbUser();
  if (!user) return { conversations: [] };
  const rows = await db
    .select({ id: conversations.id, title: conversations.title, updatedAt: conversations.updatedAt })
    .from(conversations)
    .where(eq(conversations.userId, user.id))
    .orderBy(desc(conversations.updatedAt))
    .limit(50);
  return { conversations: rows.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updatedAt.toISOString() })) };
}

export type AssistantMessageDto = {
  id: string;
  role: string;
  content: string;
  blocks: unknown[];
  createdAt: string;
};

export async function getConversationAction(id: string): Promise<{ messages: AssistantMessageDto[] }> {
  const user = await getDbUser();
  if (!user) return { messages: [] };
  const [conversation] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, user.id)))
    .limit(1);
  if (!conversation) return { messages: [] };

  const rows = await db
    .select()
    .from(assistantMessages)
    .where(eq(assistantMessages.conversationId, id))
    .orderBy(asc(assistantMessages.createdAt));
  return {
    messages: rows.map((m) => ({ id: m.id, role: m.role, content: m.content, blocks: m.blocks, createdAt: m.createdAt.toISOString() })),
  };
}

export async function deleteConversationAction(id: string): Promise<{ success: boolean }> {
  const user = await getDbUser();
  if (!user) return { success: false };
  await db.delete(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, user.id)));
  revalidatePath("/assistant");
  return { success: true };
}

const forwardSchema = z.object({ leadId: z.string().uuid(), channel: z.enum(["telegram", "email"]) });
const emailSchema = z.object({ leadId: z.string().uuid() });
const dripSchema = z.object({ businessId: z.string().uuid() });

const RECORD_ACTIONS = new Set(["create_lead", "update_lead", "add_lead_note", "set_lead_tags", "set_lead_status", "bulk_set_lead_status"]);

/**
 * Executes a proposed action the user confirmed in the chat (or submitted via a rendered form).
 * Re-checks ownership and performs the work here — never in the model loop.
 */
export async function executeAssistantAction(input: {
  action: string;
  params: Record<string, unknown>;
}): Promise<{ success: boolean; message?: string; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  const action = String(input.action ?? "");
  const params = (input.params ?? {}) as Record<string, unknown>;

  // Record-maintenance actions reuse the exact tool the model would call.
  if (RECORD_ACTIONS.has(action)) {
    const out = await runAssistantTool({ userId: user.id }, action, params as never);
    const result = out.result as { error?: unknown } | null;
    if (result && typeof result === "object" && "error" in result && result.error) {
      return { success: false, error: String(result.error) };
    }
    revalidatePath("/assistant");
    revalidatePath("/leads");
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
      .where(and(eq(leads.id, leadId), eq(businesses.userId, user.id)))
      .limit(1);
    if (!lead) return { success: false, error: "Lead not found." };
    const who = lead.personName ?? lead.username ?? "Lead";

    if (channel === "telegram") {
      const [itg] = await db.select().from(integrations).where(and(eq(integrations.userId, user.id), eq(integrations.provider, "telegram"), eq(integrations.enabled, true))).limit(1);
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
      if (!ok) return { success: false, error: "Telegram rejected the message — check that your Chat ID is correct." };
      return { success: true, message: "Sent to Telegram." };
    }

    const emailIntegration = (await db.select().from(integrations).where(and(eq(integrations.userId, user.id), eq(integrations.enabled, true)))).find((i) => i.provider === "resend" || i.provider === "sendgrid");
    if (!emailIntegration) return { success: false, error: "No email provider configured." };
    const emailCfg = emailIntegration.config as { apiKey?: string; fromName?: string; fromEmail?: string } | undefined;
    if (!emailCfg?.apiKey) return { success: false, error: "Email provider API key is missing." };
    const res = await sendCompanyEmail({
      to: user.email,
      subject: `Lead status: ${who} (${lead.score}/100)`,
      body: [who, `${lead.platform.toUpperCase()} · score ${lead.score}/100`, `Status: ${lead.status}`, lead.reason ? `Why: ${lead.reason}` : null, lead.postUrl].filter(Boolean).join("\n"),
      provider: emailIntegration.provider as "resend" | "sendgrid",
      apiKey: emailCfg.apiKey,
      fromName: emailCfg.fromName || "Velosig",
      fromEmail: emailCfg.fromEmail,
    });
    return res.ok ? { success: true, message: `Emailed to ${user.email}.` } : { success: false, error: res.error };
  }

  if (action === "send_outreach_email") {
    const parsed = emailSchema.safeParse(params);
    if (!parsed.success) return { success: false, error: "Invalid request." };
    const [row] = await db
      .select({ lead: leads, business: businesses })
      .from(leads)
      .innerJoin(businesses, eq(businesses.id, leads.businessId))
      .where(and(eq(leads.id, parsed.data.leadId), eq(businesses.userId, user.id)))
      .limit(1);
    if (!row) return { success: false, error: "Lead not found." };
    const { lead, business } = row;
    if (!lead.email) return { success: false, error: "This lead has no email address." };

    const emailIntegration = (await db.select().from(integrations).where(and(eq(integrations.userId, user.id), eq(integrations.enabled, true)))).find((i) => i.provider === "resend" || i.provider === "sendgrid");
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
    void notifyOwnerContacted(user.id, { name: lead.personName ?? lead.username ?? "Lead", platform: lead.platform, score: lead.score, postUrl: lead.postUrl, email: lead.email }, business.name);
    revalidatePath("/leads");
    return { success: true, message: `Emailed ${lead.email}.` };
  }

  if (action === "run_follow_ups") {
    const parsed = dripSchema.safeParse(params);
    if (!parsed.success) return { success: false, error: "Invalid request." };
    const [owned] = await db.select({ id: businesses.id }).from(businesses).where(and(eq(businesses.id, parsed.data.businessId), eq(businesses.userId, user.id))).limit(1);
    if (!owned) return { success: false, error: "Business not found." };
    const { executePipelineDrip } = await import("@/lib/pipelines/drip");
    const result = await executePipelineDrip(parsed.data.businessId);
    revalidatePath("/pipelines");
    const detail = `${result.sent} sent, ${result.skipped} skipped, ${result.failed} failed`;
    if (result.errors.length && !result.sent) return { success: false, error: result.errors[0] };
    return { success: true, message: `Follow-ups run: ${detail}.` };
  }

  return { success: false, error: "Unknown action." };
}
