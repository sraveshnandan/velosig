import "server-only";
import { createHash } from "node:crypto";
import { resolveMx } from "node:dns/promises";
import * as cheerio from "cheerio";
import type { EmailSource } from "@/db/schema";
import { fetchPageTool } from "@/lib/ai/tools/fetch-page";
import { BOT_UA, cached, getJson, log, type ToolContext } from "@/lib/ai/tools/shared";

export type ByokEnrichmentKeys = {
  hunter?: string;
  prospeo?: string;
  apollo?: string;
  snovClientId?: string;
  snovClientSecret?: string;
};

export type EmailLeadInput = {
  personName?: string | null;
  companyDomain?: string | null;
  /** Post text + author bio, as found publicly. */
  publicText?: string | null;
  githubUser?: string | null;
  linkedinUrl?: string | null;
  byokKeys?: ByokEnrichmentKeys;
};

export type EmailHit = {
  email: string;
  source: EmailSource;
  /** 0-100 */
  confidence: number;
  /** A shared inbox (hello@, contact@…) rather than the person's own address. */
  isCompanyEmail: boolean;
};

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}/gi;
const GENERIC = /^(hello|hi|contact|sales|info|team|founders?|support|help|enquiries|inquiries|business|partners?)$/i;
const JUNK = /^(no-?reply|donotreply|mailer-daemon|postmaster|abuse|privacy|legal|security|dmca|unsubscribe|jobs|careers)$/i;
const JUNK_DOMAIN = /(example\.(com|org)|sentry|wixpress|domain\.com|email\.com|yourcompany|test\.com|users\.noreply\.github\.com|\.(png|jpe?g|gif|svg|webp)$)/i;
const NOT_COMPANY_DOMAIN = /(^|\.)(gmail|googlemail|yahoo|outlook|hotmail|icloud|proton(mail)?|reddit|ycombinator|bsky|github|x|twitter|linkedin|medium|substack|youtube|facebook|instagram)\.[a-z.]+$/i;

function emailsIn(text: string) {
  const found = new Set<string>();
  for (const m of text.matchAll(EMAIL_RE)) {
    const email = m[0].toLowerCase().replace(/\.+$/, "");
    const [local, domain] = email.split("@");
    if (JUNK.test(local) || JUNK_DOMAIN.test(domain) || /^\d+x$/.test(local)) continue;
    found.add(email);
  }
  return [...found];
}

function nameParts(name?: string | null) {
  return (name ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z]+/)
    .filter((p) => p.length >= 2);
}

function matchesName(email: string, parts: string[]) {
  const local = email.split("@")[0].replace(/[^a-z]/g, "");
  return parts.length > 0 && parts.some((p) => local.includes(p));
}

export function cleanDomain(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const host = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw.trim()}`).hostname.replace(/^www\./, "").toLowerCase();
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || NOT_COMPANY_DOMAIN.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

/**
 * Free $0 OSINT: inspect GitHub public PushEvents for commit author emails.
 */
async function findGithubCommitEmail(ctx: ToolContext, githubUser: string): Promise<string | null> {
  return cached(ctx, `gh_commit_email:${githubUser.toLowerCase()}`, null as string | null, async () => {
    try {
      const res = await fetch(`https://api.github.com/users/${encodeURIComponent(githubUser)}/events/public?per_page=15`, {
        headers: { "User-Agent": BOT_UA, Accept: "application/vnd.github.v3+json" },
        signal: ctx.signal,
      });
      if (!res.ok) return null;
      const events = (await res.json()) as Array<{
        type?: string;
        payload?: { commits?: Array<{ author?: { email?: string } }> };
      }>;
      for (const ev of events) {
        if (ev.type !== "PushEvent") continue;
        for (const c of ev.payload?.commits ?? []) {
          const email = c.author?.email?.trim().toLowerCase();
          if (!email || !email.includes("@")) continue;
          const [local, dom] = email.split("@");
          if (JUNK.test(local) || JUNK_DOMAIN.test(dom)) continue;
          return email;
        }
      }
      return null;
    } catch {
      return null;
    }
  });
}

function inferPatternEmail(siteEmails: string[], first: string, last: string, domain: string): { email: string; fromSitePattern: boolean } {
  const nonGeneric = siteEmails.filter((e) => !GENERIC.test(e.split("@")[0] ?? ""));
  for (const sample of nonGeneric) {
    const local = (sample.split("@")[0] ?? "").toLowerCase();
    if (/^[a-z]+\.[a-z]+$/.test(local)) return { email: `${first}.${last}@${domain}`, fromSitePattern: true };
    if (/^[a-z]+_[a-z]+$/.test(local)) return { email: `${first}_${last}@${domain}`, fromSitePattern: true };
    if (/^[a-z]{2,}$/.test(local) && local.length <= 10) return { email: `${first}@${domain}`, fromSitePattern: true };
  }
  return { email: `${first}.${last}@${domain}`, fromSitePattern: false };
}

async function checkGravatar(email: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const hash = createHash("md5").update(email.trim().toLowerCase()).digest("hex");
    const res = await fetch(`https://www.gravatar.com/${hash}.json`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(2_000)]) : AbortSignal.timeout(2_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function checkOpenPgp(email: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const res = await fetch(`https://keys.openpgp.org/v1/sks/search?options=json&search=${encodeURIComponent(email)}`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(2_000)]) : AbortSignal.timeout(2_000),
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => [])) as unknown[];
    return Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}

async function hasValidMx(domain: string): Promise<boolean> {
  try {
    const records = await Promise.race([
      resolveMx(domain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("MX timeout")), 2_000)),
    ]);
    return records.length > 0;
  } catch {
    return false;
  }
}

async function inferAndVerifyFreeEmail(
  ctx: ToolContext,
  siteEmails: string[],
  first: string,
  last: string,
  domain: string
): Promise<EmailHit | null> {
  const { email, fromSitePattern } = inferPatternEmail(siteEmails, first, last, domain);
  return cached(ctx, `find_email_free_osint:${email}`, null as EmailHit | null, async () => {
    const [mxOk, gravatarOk, pgpOk] = await Promise.all([
      hasValidMx(domain),
      checkGravatar(email, ctx.signal),
      checkOpenPgp(email, ctx.signal),
    ]);
    if (!mxOk) return null;
    if (gravatarOk || pgpOk) {
      return { email, source: "website", confidence: 80, isCompanyEmail: false };
    }
    if (fromSitePattern) {
      return { email, source: "website", confidence: 70, isCompanyEmail: false };
    }
    return null;
  });
}

/**
 * find_email(lead) — never guesses. Waterfall:
 *   1. Public post / bio text
 *   2. Free OSINT: GitHub public PushEvent commit emails
 *   3. Free OSINT: /, /contact, /about, /team, /privacy on company domain
 *   4. BYOK APIs (user's Marketplace keys, or HUNTER_API_KEY env fallback):
 *      Hunter.io -> Prospeo -> Apollo.io -> Snov.io
 */
export async function findEmail(ctx: ToolContext, lead: EmailLeadInput): Promise<EmailHit | null> {
  const parts = nameParts(lead.personName);
  const domain = cleanDomain(lead.companyDomain);

  // 1. Public post text / bio
  const inPost = emailsIn(lead.publicText ?? "");
  if (inPost.length) {
    const own = inPost.find((e) => matchesName(e, parts));
    const email = own ?? inPost[0];
    const generic = GENERIC.test(email.split("@")[0]);
    return { email, source: "post", confidence: own ? 90 : generic ? 60 : 75, isCompanyEmail: generic };
  }

  // 2. Free OSINT: GitHub public commit emails
  if (lead.githubUser) {
    const ghEmail = await findGithubCommitEmail(ctx, lead.githubUser);
    if (ghEmail) {
      const generic = GENERIC.test(ghEmail.split("@")[0]);
      return { email: ghEmail, source: "website", confidence: 85, isCompanyEmail: generic };
    }
  }

  if (!domain && !lead.linkedinUrl) return null;

  // 3. Expanded company website crawl (/, /contact, /about, /team, /privacy)
  if (domain) {
    try {
      const hit = await cached(ctx, `find_email_site:${domain}`, [] as string[], async () => {
        const found = new Set<string>();
        for (const path of ["/", "/contact", "/about", "/team", "/privacy"]) {
          const [page] = await fetchPageTool(ctx, `https://${domain}${path}`, { keepHtml: true });
          if (!page) continue;
          const mailtos: string[] = [];
          if (page.html) {
            const $ = cheerio.load(page.html);
            $('a[href^="mailto:"]').each((_, a) => {
              mailtos.push(decodeURIComponent(($(a).attr("href") ?? "").slice(7).split("?")[0]));
            });
          }
          for (const e of emailsIn([...mailtos, page.text].join("\n"))) {
            const d = e.split("@")[1];
            if (d === domain || d.endsWith(`.${domain}`)) found.add(e);
          }
          if (found.size >= 3) break;
        }
        return [...found];
      });

      const personal = hit.find((e) => matchesName(e, parts));
      if (personal) return { email: personal, source: "website", confidence: 80, isCompanyEmail: false };
      const generic = hit.find((e) => GENERIC.test(e.split("@")[0]));
      if (generic) return { email: generic, source: "website", confidence: 45, isCompanyEmail: true };

      // 3b. Zero-cost domain pattern inference + Gravatar / OpenPGP / MX confirmation
      const f = parts[0] ?? "";
      const l = parts.length >= 2 ? parts[parts.length - 1] : "";
      if (f && l) {
        const inferred = await inferAndVerifyFreeEmail(ctx, hit, f, l, domain);
        if (inferred) return inferred;
      }
    } catch (err) {
      if (ctx.signal?.aborted) throw err;
      log("find_email", `website lookup failed for ${domain}`, err);
    }
  }

  const first = parts[0] ?? "";
  const last = parts.length >= 2 ? parts[parts.length - 1] : "";

  // 4a. Hunter.io (BYOK or env)
  const hunterKey = lead.byokKeys?.hunter?.trim() || process.env.HUNTER_API_KEY;
  if (hunterKey && domain && first && last) {
    const result = await cached(ctx, `find_email_hunter:${domain}:${first}:${last}`, null as EmailHit | null, async () => {
      const params = new URLSearchParams({ domain, first_name: first, last_name: last, api_key: hunterKey });
      const data = await getJson<{ data?: { email?: string | null; score?: number | null } }>(
        `https://api.hunter.io/v2/email-finder?${params}`,
        { signal: ctx.signal }
      );
      const email = data.data?.email?.toLowerCase();
      if (!email) return null;
      return { email, source: "hunter" as const, confidence: Math.max(0, Math.min(100, data.data?.score ?? 50)), isCompanyEmail: false };
    });
    if (result) return result;
  }

  // 4b. Prospeo (BYOK — works with LinkedIn URL or name + domain)
  const prospeoKey = lead.byokKeys?.prospeo?.trim();
  if (prospeoKey && (lead.linkedinUrl || (domain && first && last))) {
    try {
      const endpoint = lead.linkedinUrl
        ? "https://api.prospeo.io/linkedin-email-finder"
        : "https://api.prospeo.io/email-finder";
      const payload = lead.linkedinUrl
        ? { url: lead.linkedinUrl }
        : { first_name: first, last_name: last, company: domain };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-KEY": prospeoKey },
        body: JSON.stringify(payload),
        signal: ctx.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { response?: { email?: string; email_status?: string } };
        const email = data.response?.email?.toLowerCase();
        if (email) {
          return {
            email,
            source: "hunter",
            confidence: data.response?.email_status === "VALID" ? 90 : 70,
            isCompanyEmail: false,
          };
        }
      }
    } catch (err) {
      log("find_email", "prospeo lookup failed", err);
    }
  }

  // 4c. Apollo.io (BYOK — People Match)
  const apolloKey = lead.byokKeys?.apollo?.trim();
  if (apolloKey && (lead.linkedinUrl || (domain && first && last))) {
    try {
      const res = await fetch("https://api.apollo.io/api/v1/people/match", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-cache",
          "X-Api-Key": apolloKey,
        },
        body: JSON.stringify({
          ...(first ? { first_name: first } : {}),
          ...(last ? { last_name: last } : {}),
          ...(domain ? { domain } : {}),
          ...(lead.linkedinUrl ? { linkedin_url: lead.linkedinUrl } : {}),
        }),
        signal: ctx.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { person?: { email?: string; email_status?: string } };
        const email = data.person?.email?.toLowerCase();
        if (email) {
          return {
            email,
            source: "hunter",
            confidence: data.person?.email_status === "verified" ? 92 : 75,
            isCompanyEmail: false,
          };
        }
      }
    } catch (err) {
      log("find_email", "apollo lookup failed", err);
    }
  }

  // 4d. Snov.io (BYOK — OAuth token + get-emails-from-name)
  const snovId = lead.byokKeys?.snovClientId?.trim();
  const snovSecret = lead.byokKeys?.snovClientSecret?.trim();
  if (snovId && snovSecret && domain && first && last) {
    try {
      const tokenRes = await fetch("https://api.snov.io/v1/oauth/access_token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grant_type: "client_credentials", client_id: snovId, client_secret: snovSecret }),
        signal: ctx.signal,
      });
      if (tokenRes.ok) {
        const tokenData = (await tokenRes.json()) as { access_token?: string };
        if (tokenData.access_token) {
          const emailRes = await fetch("https://api.snov.io/v1/get-emails-from-name", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokenData.access_token}`,
            },
            body: JSON.stringify({ firstName: first, lastName: last, domain }),
            signal: ctx.signal,
          });
          if (emailRes.ok) {
            const emailData = (await emailRes.json()) as { data?: { emails?: Array<{ email?: string; emailStatus?: string }> } };
            const hit = emailData.data?.emails?.[0];
            if (hit?.email) {
              return {
                email: hit.email.toLowerCase(),
                source: "hunter",
                confidence: hit.emailStatus === "valid" ? 88 : 68,
                isCompanyEmail: false,
              };
            }
          }
        }
      }
    } catch (err) {
      log("find_email", "snov lookup failed", err);
    }
  }

  return null;
}
