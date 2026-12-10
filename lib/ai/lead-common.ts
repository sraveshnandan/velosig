import "server-only";
import { eq } from "drizzle-orm";
import { db, leadRuns, type Business, type LeadQuery, type LeadRun } from "@/db";
import { clip } from "@/lib/ai/tools/shared";
import type { SearchScope } from "@/lib/search-scope";

/** Shared by the web agent (lead-agent.ts) and the cloud computer agent (computer-agent.ts). */

/** Per-segment guidance for the search plan, qualification and drafting prompts. */
export const SCOPE_GUIDANCE: Record<SearchScope, { plan: string; qualify: string; draft: string }> = {
  all: {
    plan: "Cover the best-fit audience from the business profile across individuals, startups, and companies.",
    qualify: "Score fitScore based on how well the author matches the business's target audience and buyer roles.",
    draft: "Match the tone of the poster (casual for solo creators, ROI-focused for founders/teams).",
  },
  individual: {
    plan: "TARGET SEGMENT: INDIVIDUALS (solo users, creators, consumers, freelancers). Prioritize Reddit, Bluesky, and web/X queries using personal-use, solo-workflow, and 'alternative to <tool>' phrasing.",
    qualify: "TARGET SEGMENT: INDIVIDUALS. Do NOT penalize posts for lacking a company name, domain, or job title. Score fitScore on personal need, urgency, and solo/prosumer fit. Reject corporate RFP/procurement posts.",
    draft: "TARGET SEGMENT: INDIVIDUALS. Keep outreach casual, helpful, and friction-free (self-serve / quick-try CTA rather than enterprise sales calls).",
  },
  company: {
    plan: "TARGET SEGMENT: COMPANIES (SMBs, startups, agencies, 2-200 person teams). Prioritize LinkedIn posts/profiles, Reddit (r/SaaS, r/Entrepreneur, r/smallbusiness), Hacker News, and web queries about team workflows, hiring, and ROI.",
    qualify: "TARGET SEGMENT: COMPANIES (SMBs & startups). Reward founders, owners, operators, and team-level workflow pain. Down-rank purely hobbyist/personal posts unless they indicate a business.",
    draft: "TARGET SEGMENT: COMPANIES. Focus on practical outcomes, saving team time, and fast ROI.",
  },
  enterprise: {
    plan: "TARGET SEGMENT: ENTERPRISE (mid-market & large organizations, 200+ employees). Prioritize LinkedIn, Hacker News, GitHub orgs, and web queries around scale bottlenecks, security/compliance (SOC2, SSO, audit), vendor evaluation, and leadership (VP, Director, CTO, Head of).",
    qualify: "TARGET SEGMENT: ENTERPRISE. Heavily reward identifiable company, companyDomain, and senior decision-maker roles (VP, Director, Head, C-level) or multi-team/compliance intent. Reject or score low on solo/hobbyist/consumer posts.",
    draft: "TARGET SEGMENT: ENTERPRISE. Write concise, executive, consultative outreach focused on reliability, security, and measurable org-wide impact.",
  },
};

export const HOT_SCORE = 80;
export const MIN_INTENT = 40;

/** Only leads from the last month: posts/comments older than this are never saved. */
export const MAX_LEAD_AGE_DAYS = 30;
const DAY = 86_400_000;

/** Start of the lead window, e.g. "2026-10-21". */
export function leadWindowStart() {
  return new Date(Date.now() - MAX_LEAD_AGE_DAYS * DAY).toISOString().slice(0, 10);
}
export function today() {
  return new Date().toISOString().slice(0, 10);
}

/** Parses a post date; null when missing, invalid or in the future. */
export function parsePostDate(v?: string | null) {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) || t > Date.now() + DAY ? null : new Date(t);
}

/** True when the date is known and older than the lead window. */
export function isTooOld(date: Date | null) {
  return !!date && date.getTime() < Date.now() - MAX_LEAD_AGE_DAYS * DAY;
}

/** Prompt line telling the model about the window (with today's date so it can resolve "3d", "2w", "Oct 12"). */
export function recencyRule() {
  return `Today is ${today()}. ONLY people whose post or comment is from the last ${MAX_LEAD_AGE_DAYS} days (on or after ${leadWindowStart()}) count — reject anything older. Convert relative dates ("3h", "5d", "2w", "1mo", "Oct 12") to an ISO date in "postedAt"; if no date is visible, use null.`;
}

/** Total wall time of one run (both phases). Kept under the 300 s job timeout so we can finish cleanly. */
export const RUN_BUDGET_MS = 285_000;
export const MAX_COMPUTER_TURNS = 40;

/** Rescale score when both scores are ≤ 10 (0-10 scale fallback). */
export function toPercent<T extends { intentScore: number; fitScore: number }>(x: T): T {
  if (x.intentScore <= 10 && x.fitScore <= 10 && x.intentScore + x.fitScore > 0) {
    return { ...x, intentScore: x.intentScore * 10, fitScore: x.fitScore * 10 };
  }
  return x;
}

export function normalizeUrl(raw: string) {
  try {
    const u = new URL(raw);
    u.hash = "";
    u.hostname = u.hostname.toLowerCase().replace(/^(www|old|np|m)\.reddit\.com$/, "www.reddit.com").replace(/^(mobile\.)?twitter\.com$/, "x.com");
    for (const p of [...u.searchParams.keys()]) if (/^(utm_|ref|ref_src|s|si|share_id|t)$/i.test(p) || p.startsWith("utm_")) u.searchParams.delete(p);
    return u.toString().replace(/\/$/, "");
  } catch {
    return raw.trim();
  }
}

export function words(text: string, max: number) {
  const parts = text.trim().split(/\s+/);
  return parts.length <= max ? text.trim() : `${parts.slice(0, max).join(" ")}…`;
}

export function safeUrl(v: string | null | undefined) {
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function businessBrief(b: Business) {
  const icp = b.idealCustomerProfile;
  return [
    `Business: ${b.name} (${b.website})`,
    b.tagline && `Tagline: ${b.tagline}`,
    b.summary && `What it does: ${b.summary}`,
    b.industry && `Industry: ${b.industry} · Type: ${b.productType ?? "other"}`,
    b.targetAudience.length && `Target audience: ${b.targetAudience.join("; ")}`,
    icp?.roles.length && `Buyer roles: ${icp.roles.join(", ")} · Company size: ${icp.companySize || "any"}`,
    icp?.painPoints.length && `Pain points: ${icp.painPoints.join("; ")}`,
    b.competitors.length && `Competitors: ${b.competitors.join(", ")}`,
    b.keywords.length && `Buying-intent phrases: ${b.keywords.slice(0, 15).join("; ")}`,
    b.pricing && `Pricing: ${b.pricing.model}${b.pricing.plans.length ? ` (${b.pricing.plans.map((p) => `${p.name} ${p.price}`).join(", ")})` : ""}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/* ---------- Run state reporter ---------- */

export type ReportPatch = {
  step?: string;
  thinking?: string | null;
  progress?: number;
  sources?: string[];
  queries?: LeadQuery[];
  /** Any other lead_runs columns (turns, needsHuman, computerId…). */
  extra?: Partial<LeadRun>;
};

export function createReporter(runId: string) {
  const state = { leadsFound: 0, hotLeads: 0, emailsFound: 0, progress: 1 };
  /** Lets a phase remap progress into its slice and pin the visible step (deep runs). */
  const phase: { map: (p: number) => number; step: string | null } = { map: (p) => p, step: null };
  let chain = Promise.resolve();

  const report = (patch: ReportPatch) => {
    // Progress never moves backwards.
    if (patch.progress != null) state.progress = Math.max(state.progress, Math.min(99, Math.round(phase.map(patch.progress))));
    const set: Partial<LeadRun> = {
      progress: state.progress,
      leadsFound: state.leadsFound,
      hotLeads: state.hotLeads,
      emailsFound: state.emailsFound,
      ...patch.extra,
    };
    if (patch.step) set.currentStep = phase.step ?? patch.step;
    if (patch.thinking !== undefined) set.thinking = patch.thinking ? clip(patch.thinking.replace(/\s+/g, " ").trim(), 120) : null;
    if (patch.sources) set.sources = patch.sources;
    if (patch.queries) set.queries = patch.queries;
    // Serialize writes so an older update never lands after a newer one.
    chain = chain
      .then(() => db.update(leadRuns).set(set).where(eq(leadRuns.id, runId)).then(() => undefined))
      .catch((err) => console.warn("[lead-run] progress update failed:", (err as Error).message));
    return chain;
  };

  return { state, phase, report, flush: () => chain };
}

export type Reporter = ReturnType<typeof createReporter>;
