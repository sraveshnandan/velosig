import "server-only";

import { and, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { businesses, db, leads, type LeadPlatform, type OutreachItem } from "@/db";
import { writeDrafts } from "@/lib/outreach/draft";
import { insertDrafts, queuedHandles } from "@/lib/outreach/queue";

export type DraftOptions = {
  businessId?: string | null;
  leadIds?: string[];
  minScore?: number;
  limit?: number;
  tone?: string;
};

/**
 * Finds the user's X leads that are not already in the queue and writes one personal DM per lead.
 * Creates drafts only — nothing is sent. Shared by the chat tool and the Outreach page button.
 */
export async function draftOutreachForLeads(
  userId: number,
  opts: DraftOptions = {}
): Promise<{ drafted: OutreachItem[]; skipped: number; alreadyQueued: number; businessName: string | null }> {
  const limit = Math.min(Math.max(1, Math.round(opts.limit ?? 10)), 25);
  const conditions = [eq(businesses.userId, userId), eq(leads.platform, "x" as LeadPlatform), isNotNull(leads.username)];
  if (opts.businessId) conditions.push(eq(businesses.id, opts.businessId));
  if (opts.leadIds?.length) conditions.push(inArray(leads.id, opts.leadIds));
  if (typeof opts.minScore === "number") conditions.push(gte(leads.score, Math.round(opts.minScore)));

  const [rows, existing] = await Promise.all([
    db
      .select({
        id: leads.id,
        name: leads.personName,
        username: leads.username,
        company: leads.company,
        role: leads.role,
        postUrl: leads.postUrl,
        reason: leads.reason,
        notes: leads.notes,
        tags: leads.tags,
        businessName: businesses.name,
      })
      .from(leads)
      .innerJoin(businesses, eq(businesses.id, leads.businessId))
      .where(and(...conditions))
      .orderBy(desc(leads.score), desc(leads.createdAt))
      .limit(limit * 3),
    queuedHandles(userId),
  ]);

  const fresh = rows
    .filter((r) => r.username && !existing.has(r.username.replace(/^@/, "").toLowerCase()))
    .slice(0, limit)
    .map((r) => ({
      id: r.id,
      name: r.name ?? r.username ?? "there",
      username: r.username!,
      company: r.company,
      role: r.role,
      postUrl: r.postUrl,
      reason: r.reason,
      notes: r.notes,
      tags: r.tags ?? [],
      businessName: r.businessName ?? "our company",
    }));

  const businessName = fresh[0]?.businessName ?? null;
  if (!fresh.length) return { drafted: [], skipped: 0, alreadyQueued: existing.size, businessName };

  const { messages, skipped } = await writeDrafts(businessName ?? "our company", fresh, { tone: opts.tone });
  if (!messages.size) return { drafted: [], skipped: fresh.length, alreadyQueued: existing.size, businessName };

  const drafted = await insertDrafts(
    userId,
    fresh
      .filter((l) => messages.has(l.id))
      .map((l) => ({
        leadId: l.id,
        targetHandle: l.username,
        targetName: l.name,
        targetUrl: l.postUrl,
        message: messages.get(l.id)!,
      }))
  );

  return { drafted, skipped, alreadyQueued: existing.size, businessName };
}
