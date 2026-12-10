import "server-only";
import { z } from "zod";
import type { Business, Lead, LeadDrafts } from "@/db";
import { geminiJson } from "@/lib/ai/gemini";
import { businessBrief, SCOPE_GUIDANCE, words } from "@/lib/ai/lead-common";
import { extractSubredditFromUrl, fetchSubredditRules } from "@/lib/ai/tools/subreddit-rules";
import { clip } from "@/lib/ai/tools/shared";
import type { LlmTarget } from "@/lib/ai/gemini";

const leadDraftSchema = z.object({
  replyComment: z.string().trim().min(1),
  directMessage: z.string().trim().min(1),
  coldEmail: z
    .object({ subject: z.string().trim().min(1), body: z.string().trim().min(1) })
    .nullish()
    .catch(null),
});

/**
 * Writes the 90/10 Help-First outreach drafts for a single saved lead.
 *
 * Runs are time-boxed, so a search can save leads before its drafting phase starts (typically a
 * deep run whose web phase is capped at ~90 s, or a long run that reaches its hard stop). Those
 * leads are still valid leads with a missing draft; this generates them on demand.
 */
export async function generateLeadDrafts(
  business: Business,
  lead: Lead,
  { target, signal }: { target?: LlmTarget | null; signal?: AbortSignal } = {}
): Promise<LeadDrafts> {
  const scopeGuide = SCOPE_GUIDANCE[lead.searchScope] ?? SCOPE_GUIDANCE.all;
  const subreddit = lead.platform === "reddit" ? extractSubredditFromUrl(lead.postUrl) : null;
  const rules = subreddit ? await fetchSubredditRules(subreddit, signal).catch(() => null) : null;

  const system = `You write outreach drafts for ${business.name} (${business.website || "no website"}) that a human will review before posting.

## 90/10 Help-First Formula (MANDATORY)
For EVERY replyComment you must follow this two-part structure:

**Paragraph 1 (90% — Pure Help, 0% product):**
Give concrete, technically sound advice that directly solves the poster's stated problem. Do NOT mention ${business.name} or any product. Imagine you are an experienced practitioner sharing real knowledge.

**Paragraph 2 (10% — Optional soft disclosure):**
Only if highly relevant, add ONE sentence: "Full disclosure: I built ${business.name}, which automates this exact step if you want to save time. Otherwise the manual approach above works great!"
Skip this paragraph entirely if the community bans self-promotion or if the connection feels forced.

## Rules
- replyComment: max 80 words. No hype, no emoji spam.
- directMessage: max 60 words, friendly, references their specific post, ends with a low-pressure open question.
- coldEmail: ONLY when hasEmail is true — {"subject": max 8 words, "body": max 120 words, plain text, references their post, one soft CTA}. Otherwise null.
- If bansLinks is true: produce a text-only replyComment with zero URLs.
- If bansPromotion is true: skip the disclosure paragraph entirely; replyComment must be 100% helpful advice only.
- Write naturally like a peer, in the language of the post.
- ${scopeGuide.draft}

Reply with ONLY JSON: {"replyComment":string,"directMessage":string,"coldEmail":{"subject":string,"body":string}|null}

${businessBrief(business)}`;

  const user = JSON.stringify({
    platform: lead.platform,
    author: lead.personName ?? lead.username,
    role: lead.role,
    company: lead.company,
    hasEmail: !!lead.email,
    whyLead: lead.reason,
    bansLinks: rules?.bansLinks ?? false,
    bansPromotion: rules?.bansPromotion ?? false,
    post: clip(`${lead.postExcerpt ?? ""}`, 1200),
    postUrl: lead.postUrl,
  });

  const result = await geminiJson(leadDraftSchema, system, `Lead:\n${user}`, {
    signal,
    maxTokens: 3_000,
    targets: target ? [target] : [],
  });
  if (!result) throw new Error("The AI provider did not return a draft.");

  return {
    replyComment: words(result.replyComment, 80),
    directMessage: words(result.directMessage, 60),
    coldEmail:
      lead.email && result.coldEmail
        ? { subject: clip(result.coldEmail.subject, 120), body: words(result.coldEmail.body, 160) }
        : null,
    safetyTip: rules?.safetyTip ?? null,
    bansLinks: rules?.bansLinks ?? false,
    bansPromotion: rules?.bansPromotion ?? false,
    deanonTrail: lead.drafts?.deanonTrail ?? null,
  };
}
