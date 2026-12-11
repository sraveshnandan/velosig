import "server-only";

export type SubredditRules = {
  subreddit: string;
  allowLinks: boolean;
  allowSelfPromo: boolean;
  minKarma: number | null;
  rules: string[];
  // Aliases for lead-drafts compatibility
  safetyTip: string | null;
  bansLinks: boolean;
  bansPromotion: boolean;
};

export async function fetchSubredditRules(subreddit: string, _signal?: AbortSignal): Promise<SubredditRules> {
  void _signal;
  const clean = subreddit.replace(/^r\//, "").trim();
  const rules: string[] = [];
  let allowLinks = true;
  let allowSelfPromo = true;
  let minKarma: number | null = null;

  try {
    const res = await fetch(`https://www.reddit.com/r/${clean}/about.json`, {
      headers: { "User-Agent": "Scout/1.0" },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = (await res.json()) as { data?: { public_description?: string; submission_type?: string } };
      const desc = data?.data?.public_description ?? "";
      if (desc) rules.push(desc.slice(0, 500));
      if (data?.data?.submission_type === "self") allowLinks = false;
    }
  } catch {
    // Non-fatal; fall back to defaults
  }

  try {
    const res = await fetch(`https://www.reddit.com/r/${clean}/about/rules.json`, {
      headers: { "User-Agent": "Scout/1.0" },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = (await res.json()) as { rules?: { short_name?: string; description?: string }[] };
      for (const r of data?.rules ?? []) {
        const text = `${r.short_name ?? ""}: ${r.description ?? ""}`.trim();
        if (text) rules.push(text.slice(0, 300));
        const lower = text.toLowerCase();
        if (lower.includes("no link") || lower.includes("no url") || lower.includes("no self-promo")) {
          allowLinks = false;
          allowSelfPromo = false;
        }
        if (lower.includes("karma")) {
          const match = lower.match(/(\d+)\s*karma/);
          if (match) minKarma = parseInt(match[1], 10);
        }
      }
    }
  } catch {
    // Non-fatal
  }

  const safetyTip = buildSafetyTip({ subreddit: clean, allowLinks, allowSelfPromo, minKarma, rules, safetyTip: null, bansLinks: !allowLinks, bansPromotion: !allowSelfPromo });
  return { subreddit: clean, allowLinks, allowSelfPromo, minKarma, rules, safetyTip, bansLinks: !allowLinks, bansPromotion: !allowSelfPromo };
}

export function buildSafetyTip(rules: SubredditRules): string {
  const tips: string[] = [];
  if (!rules.allowLinks) tips.push("Links are not allowed — use text-only reply");
  if (!rules.allowSelfPromo) tips.push("Self-promotion is restricted — disclose transparently");
  if (rules.minKarma) tips.push(`Requires ${rules.minKarma}+ karma to post`);
  return tips.length ? tips.join(" · ") : "Community allows links and self-promotion";
}

export function extractSubredditFromUrl(postUrl: string): string | null {
  try {
    const m = postUrl.match(/reddit\.com\/r\/([A-Za-z0-9_]+)/i);
    return m?.[1] ?? null;
  } catch {
    return null;
  }
}
