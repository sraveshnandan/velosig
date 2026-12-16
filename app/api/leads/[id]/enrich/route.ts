import { and, eq, inArray } from "drizzle-orm";
import { businesses, db, integrations, leads } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { deAnonymizeLead } from "@/lib/ai/enrichment";
import { agentReachSearch, createToolContext, extractBioSignals, findEmail } from "@/lib/ai/tools";
import type { ByokEnrichmentKeys } from "@/lib/ai/tools/find-email";
import type { ContactEnrichment } from "@/db/schema";
import { getPlan } from "@/lib/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

const reachChannel = (platform: string) => {
  if (platform === "github") return "github" as const;
  if (platform === "reddit") return "reddit" as const;
  return "web" as const;
};

/** Enriches one lead with read-only public evidence and provider-backed email discovery. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  if (getPlan(user) !== "pro") return Response.json({ error: "Contact enrichment is available on Pro." }, { status: 403 });

  const { id } = await params;
  const [row] = await db
    .select({ lead: leads, businessId: businesses.id })
    .from(leads)
    .innerJoin(businesses, eq(businesses.id, leads.businessId))
    .where(and(eq(leads.id, id), eq(businesses.userId, user.id)))
    .limit(1);
  if (!row) return Response.json({ error: "Lead not found." }, { status: 404 });

  const lead = row.lead;
  const ctx = createToolContext(AbortSignal.timeout(35_000), 4);
  const baseText = [lead.personName, lead.username, lead.company, lead.role, lead.postExcerpt, lead.profileUrl].filter(Boolean).join("\n");
  const query = [lead.personName, lead.username, lead.company, lead.companyDomain].filter(Boolean).join(" ").slice(0, 180);
  const evidence = query
    ? await agentReachSearch(ctx, reachChannel(lead.platform), query)
    : [];
  const evidenceText = evidence.map((item) => `${item.title}\n${item.text}\n${item.url}`).join("\n").slice(0, 12_000);
  const publicText = `${baseText}\n${evidenceText}`.trim();
  const signals = extractBioSignals(publicText);

  const providerRows = await db
    .select({ provider: integrations.provider, config: integrations.config })
    .from(integrations)
    .where(and(eq(integrations.userId, user.id), eq(integrations.enabled, true), inArray(integrations.provider, ["hunter", "prospeo", "apollo", "snov"])));
  const byokKeys: ByokEnrichmentKeys = {};
  for (const provider of providerRows) {
    const config = provider.config ?? {};
    if (provider.provider === "hunter" && typeof config.apiKey === "string") byokKeys.hunter = config.apiKey;
    if (provider.provider === "prospeo" && typeof config.apiKey === "string") byokKeys.prospeo = config.apiKey;
    if (provider.provider === "apollo" && typeof config.apiKey === "string") byokKeys.apollo = config.apiKey;
    if (provider.provider === "snov") {
      if (typeof config.clientId === "string") byokKeys.snovClientId = config.clientId;
      if (typeof config.clientSecret === "string") byokKeys.snovClientSecret = config.clientSecret;
    }
  }

  const enriched = await deAnonymizeLead(ctx, {
    username: lead.username,
    personName: lead.personName,
    role: lead.role,
    company: lead.company,
    companyDomain: lead.companyDomain,
    email: lead.email,
    platform: lead.platform,
    publicText,
  });
  const email = await findEmail(ctx, {
    personName: enriched.personName,
    companyDomain: enriched.companyDomain,
    publicText,
    githubUser: signals.githubUser,
    linkedinUrl: signals.linkedinSlug ? `https://www.linkedin.com/in/${signals.linkedinSlug}` : lead.profileUrl,
    byokKeys,
  });
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const contact: ContactEnrichment = {
    status: email || enriched.personName || enriched.company ? "complete" : "not_found",
    provider: email?.source === "hunter" ? "hunter" : evidence.length ? "agent-reach" : "native",
    confidence: Math.max(email?.confidence ?? 0, enriched.personName ? 70 : 0),
    identity: {
      personName: enriched.personName,
      role: enriched.role,
      company: enriched.company,
      companyDomain: enriched.companyDomain,
    },
    email: email
      ? {
          value: email.email,
          source: email.source,
          confidence: email.confidence,
          verificationStatus: email.source === "post" || email.source === "website" ? "observed" : "provider_match",
        }
      : null,
    phone: null,
    evidence: evidence.slice(0, 8).map((item) => ({
      url: item.url,
      platform: item.platform,
      title: item.title,
      excerpt: item.text.slice(0, 500),
      retrievedAt: now.toISOString(),
    })),
    retrievedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };

  await db.update(leads).set({
    personName: enriched.personName ?? lead.personName,
    role: enriched.role ?? lead.role,
    company: enriched.company ?? lead.company,
    companyDomain: enriched.companyDomain ?? lead.companyDomain,
    email: email?.email ?? lead.email,
    emailSource: email?.source === "hunter" ? "hunter" : email ? "website" : lead.emailSource,
    emailConfidence: email?.confidence ?? lead.emailConfidence,
    contactEnrichment: contact,
  }).where(eq(leads.id, id));

  return Response.json({ ok: true, contact });
}
