import "server-only";

import { z } from "zod";
import { geminiJson } from "@/lib/ai/gemini";
import type { AssistantLeadRow } from "@/lib/ai/assistant/types";

const draftsSchema = z.object({
  messages: z.array(
    z.object({
      leadId: z.string(),
      message: z.string().min(20).max(600),
    })
  ),
});

export type DraftLead = Pick<AssistantLeadRow, "id" | "name" | "username" | "company" | "role" | "postUrl" | "reason" | "notes" | "tags">;

const SYSTEM = [
  "You write first-touch direct messages for a founder reaching out to someone who publicly described a problem.",
  "",
  "Voice: a real person typing quickly. Specific, warm, zero marketing.",
  "",
  "Hard rules:",
  "- 1–3 short sentences, under 280 characters total. Never longer.",
  "- Reference the concrete thing they posted (use the excerpt/reason). Never invent details.",
  "- No links, no attachments, no hashtags, no emojis, no exclamation marks.",
  "- Do not say 'I hope this email finds you well', 'I came across', 'I noticed', 'Quick question', or 'circling back'.",
  "- No pitch deck language, no feature lists, no 'synergy', no 'revolutionary'.",
  "- End with one easy question they can answer in a word or two.",
  "- Never claim you already built something for them or that you read more than the excerpt.",
  "- Vary the opening: do not start every message the same way.",
  "",
  "Return JSON: { messages: [{ leadId, message }] } with exactly one entry per lead, same leadId values.",
].join("\n");

/**
 * Writes one personalized DM per lead. Returns leadId → text for the messages the model produced.
 * Throws only when the API itself fails; a missing/invalid reply yields an empty result.
 */
export async function writeDrafts(
  businessName: string,
  leads: DraftLead[],
  opts: { tone?: string } = {}
): Promise<{ messages: Map<string, string>; skipped: number }> {
  const messages = new Map<string, string>();
  if (!leads.length) return { messages, skipped: 0 };

  const CHUNK = 8;
  for (let i = 0; i < leads.length; i += CHUNK) {
    const batch = leads.slice(i, i + CHUNK);
    const payload = batch.map((l) => ({
      leadId: l.id,
      name: l.name,
      handle: l.username ? `@${l.username}` : null,
      company: l.company,
      role: l.role,
      postUrl: l.postUrl,
      whyTheyFit: l.reason,
      notes: l.notes,
      tags: l.tags,
    }));
    const user = [
      `Our company: ${businessName}.`,
      opts.tone ? `Requested tone: ${opts.tone}.` : "",
      "",
      "Leads (write one message each):",
      JSON.stringify(payload, null, 2),
    ]
      .filter(Boolean)
      .join("\n");

    const out = await geminiJson(draftsSchema, SYSTEM, user, { maxTokens: 4_000 }).catch((err) => {
      console.error("[outreach] draft generation failed:", (err as Error).message);
      return null;
    });
    if (!out) continue;
    const valid = new Set(batch.map((l) => l.id));
    for (const m of out.messages) {
      if (!valid.has(m.leadId)) continue;
      const clean = m.message.replace(/\s+\n/g, "\n").trim().replace(/^["']|["']$/g, "");
      if (clean.length >= 20) messages.set(m.leadId, clean.slice(0, 600));
    }
  }
  return { messages, skipped: leads.length - messages.size };
}
