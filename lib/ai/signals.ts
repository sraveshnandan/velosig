/**
 * Signal taxonomy + deterministic pre-scoring.
 *
 * Apollo does not rank posts — it ranks *dated events about entities* (News topics
 * with a date range, job postings, funding rounds, headcount growth, buying intent).
 * Arrow/GTM-os does the same through named signal types (New Sheriff, Leaky Bucket,
 * Vendor Churn, Social Proxy, Expansion Signal, Tech Stack Bloat, Funding Event).
 *
 * Scout only had a keyword regex, so a post that "just released something" looked
 * exactly like any other string match. This module gives every candidate a typed
 * signal and an explainable point score — deterministic, zero LLM tokens — so the
 * word "release" becomes an *event* with a date.
 */

export const SIGNAL_TYPES = [
  "pain_public", // public complaint / question            (Arrow: Social Proxy)
  "complaint", // negative view of a current vendor   (Arrow: Vendor Churn)
  "release", // shipped / launched something       (GTM/os: company news)
  "tool_change", // moving off a tool                  (GTM/os: tool change)
  "funding", // raised money                  (Arrow: Funding Event)
  "exec_hire", // new leader in the buying seat        (Arrow: New Sheriff)
  "job_burst", // hiring push for the team we serve    (Arrow: Leaky Bucket)
  "generic", // no recognisable event
] as const;

export type SignalType = (typeof SIGNAL_TYPES)[number];

export type SignalHit = {
  type: SignalType;
  /** 0..1 — how strongly the text supports the type. */
  confidence: number;
  /** Evidence terms (short), used for the "why now" explanation. */
  evidence: string[];
};

export type SignalScore = {
  type: SignalType;
  confidence: number;
  /** 0..100 overall pre-score. Used for ordering only — the LLM still qualifies. */
  score: number;
  signalPoints: number;
  recencyPoints: number;
  engagementPoints: number;
  platformPoints: number;
  penalty: number;
  evidence: string[];
};

const DAY_MS = 86_400_000;

type Rule = { type: SignalType; weight: number; re: RegExp };

/**
 * Ordered by buying-intent strength. The first rule that fires with the highest
 * weighted confidence wins; "alternative to X" is a displacement signal, not a
 * generic pain point, so it deliberately lives in `tool_change` only.
 */
const RULES: Rule[] = [
  {
    type: "pain_public",
    weight: 26,
    re: /\b(struggl\w*|frustrat\w*|recommend(?:ation)?s?|suggestions?|looking for|need (?:a|an|some|help)|seeking (?:a|an|some)|how (?:do|does|can) (?:you|people|one)|anyone (?:else )?(?:know|have|using|recommend)|not working|doesn['’]?t work|can['’]?t (?:get|make|figure)|manual(?:ly)?|spreadsheet|painful|pain points?)\b/i,
  },
  {
    type: "complaint",
    weight: 22,
    re: /\b(terrible|awful|worst|useless|scam|disappointed|ridiculous|refund(?:ed)?|cancell?ed our|switching away|hate(?:d)? our|total mess)\b/i,
  },
  {
    type: "release",
    weight: 22,
    re: /\b(released?|releasing|launch(?:ed|ing)?|ship(?:ped|ping)?|unveil(?:ed|ing)?|announc(?:ed|ing|ement)|general availability|going live|goes live|now live|new release|release notes|v\d+\.\d+)\b/i,
  },
  {
    type: "tool_change",
    weight: 20,
    re: /\b(migrat(?:ing|ed) (?:from|off|away)|moving off|switch(?:ing|ed)? (?:from|to)|replac(?:e|ing|ement)(?: for)?|looking to replace|alternative to|outgrown)\b/i,
  },
  {
    type: "funding",
    weight: 18,
    re: /\b(series [a-d]\b|seed round|pre-seed|raised \$?\d|million (?:in )?(?:funding|seed)|funding round|valuation|ipo)\b/i,
  },
  {
    type: "exec_hire",
    weight: 18,
    re: /\b(appointed|joins as|hired as|steps in as|new (?:ceo|cro|cmo|cto|cfo|coo|vp|head of|founder)|promoted to)\b/i,
  },
  {
    type: "job_burst",
    weight: 14,
    re: /\b(hiring|we(?:'re| are) hiring|job openings?|open roles?|open positions?|multiple (?:roles|positions|openings)|recruiting|join our team|job post)\b/i,
  },
];

/** Posts that are never leads, however well they match. */
const NEGATIVES: { re: RegExp; points: number }[] = [
  {
    re: /\b(looking for (?:a )?(?:job|role|position|internship|work)|i(?:'m| am) available|open to work|seeking (?:a |new )?(?:job|role|opportunity)|my resume|resume available)\b/i,
    points: 20,
  },
  {
    re: /\b(subscribe to our newsletter|affiliate link|promo code|coupon code|discount code|giveaway|sign up for our)\b/i,
    points: 12,
  },
];

/** Platform priors: where a real person's buying talk actually shows up. */
const PLATFORM_POINTS: Record<string, number> = {
  reddit: 10,
  hackernews: 9,
  bluesky: 6,
  github: 6,
  linkedin: 8,
  x: 6,
  web: 4,
};

function countMatches(re: RegExp, text: string) {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  return (text.match(new RegExp(re.source, flags)) ?? []).length;
}

/** Classifies a candidate into one of the signal types (no LLM involved). */
export function detectSignal(title: string, text: string): SignalHit {
  const t = title ?? "";
  const b = text ?? "";
  let best: { type: SignalType; weight: number; confidence: number; evidence: string[] } | null = null;

  for (const rule of RULES) {
    const titleMatch = rule.re.exec(t);
    const bodyMatch = rule.re.exec(b);
    if (!titleMatch && !bodyMatch) continue;

    const evidence = [...new Set([titleMatch?.[0], bodyMatch?.[0]].filter(Boolean) as string[])].slice(0, 3);
    let confidence = 0.55;
    if (titleMatch) confidence += 0.2;
    if (evidence.length > 1) confidence += 0.1;
    if (countMatches(rule.re, `${t} ${b}`) >= 2) confidence += 0.1;
    confidence = Math.min(0.95, confidence);

    if (!best || rule.weight * confidence > best.weight * best.confidence) {
      best = { type: rule.type, weight: rule.weight, confidence, evidence };
    }
  }

  if (!best) return { type: "generic", confidence: 0, evidence: [] };
  return { type: best.type, confidence: Math.round(best.confidence * 100) / 100, evidence: best.evidence };
}

/** Age of a post in days; null when the date is missing or unusable. */
export function ageInDays(postedAt?: string | null) {
  if (!postedAt) return null;
  const t = Date.parse(postedAt);
  if (Number.isNaN(t) || t > Date.now() + DAY_MS) return null;
  return Math.max(0, (Date.now() - t) / DAY_MS);
}

function recencyPoints(age: number | null) {
  if (age == null) return 2; // undated: weak, but not discarded
  if (age <= 3) return 24;
  if (age <= 7) return 18;
  if (age <= 14) return 12;
  if (age <= 30) return 6;
  return 0;
}

function engagementPoints(engagement: number | undefined, commentCount: number | undefined) {
  const eng = engagement ?? 0;
  let points = eng >= 100 ? 16 : eng >= 25 ? 12 : eng >= 5 ? 8 : eng >= 1 ? 4 : 0;
  if ((commentCount ?? 0) >= 3) points = Math.min(16, points + 2);
  return points;
}

/**
 * Deterministic pre-score (0..100). Mirrors Apollo's "points for matched criteria,
 * then a total" model: signal type + recency decay + engagement + platform prior,
 * minus disqualifying patterns.
 */
export function scoreCandidate(input: {
  platform: string;
  title: string;
  text: string;
  postedAt?: string | null;
  engagement?: number;
  commentCount?: number;
}): SignalScore {
  const { platform, title, text, postedAt, engagement, commentCount } = input;
  const signal = detectSignal(title, text);
  const rule = RULES.find((r) => r.type === signal.type);
  const signalPoints = rule ? Math.round(rule.weight * signal.confidence) : 0;

  const recency = recencyPoints(ageInDays(postedAt));
  const eng = engagementPoints(engagement, commentCount);
  const plat = PLATFORM_POINTS[platform] ?? 4;

  const hay = `${title} ${text}`;
  let penalty = 0;
  for (const negative of NEGATIVES) {
    if (negative.re.test(hay)) penalty += negative.points;
  }

  const score = Math.max(0, Math.min(100, signalPoints + recency + eng + plat - penalty));
  return {
    type: signal.type,
    confidence: signal.confidence,
    score,
    signalPoints,
    recencyPoints: recency,
    engagementPoints: eng,
    platformPoints: plat,
    penalty,
    evidence: signal.evidence,
  };
}

/** Short human label, e.g. "release · 2d ago". */
export function describeSignal(score: SignalScore, postedAt?: string | null) {
  if (score.type === "generic") return "";
  const age = ageInDays(postedAt);
  const when = age == null ? "date unknown" : age < 1 ? "today" : age < 2 ? "1d ago" : `${Math.floor(age)}d ago`;
  return `${score.type.replace("_", " ")} · ${when}`;
}

/** Tag stored on the lead so the signal survives the run (no schema change needed). */
export function signalTag(score: SignalScore) {
  return score.type === "generic" ? null : `signal:${score.type}`;
}
