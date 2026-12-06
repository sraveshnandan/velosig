import "server-only";

import { and, asc, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, outreachItems, type OutreachItem } from "@/db";

export type OutreachStatus = "draft" | "queued" | "sending" | "sent" | "failed" | "skipped" | "blocked";

export const DAILY_SEND_CAP = Math.max(1, Number(process.env.X_DM_DAILY_CAP ?? "25") || 25);

export async function listOutreach(userId: number, opts: { status?: OutreachStatus | OutreachStatus[]; limit?: number } = {}): Promise<OutreachItem[]> {
  const statuses = opts.status ? (Array.isArray(opts.status) ? opts.status : [opts.status]) : null;
  const where = statuses ? and(eq(outreachItems.userId, userId), inArray(outreachItems.status, statuses)) : eq(outreachItems.userId, userId);
  return db.select().from(outreachItems).where(where).orderBy(desc(outreachItems.createdAt)).limit(opts.limit ?? 100);
}

export async function getOutreachItem(userId: number, id: string): Promise<OutreachItem | null> {
  const [row] = await db.select().from(outreachItems).where(and(eq(outreachItems.id, id), eq(outreachItems.userId, userId))).limit(1);
  return row ?? null;
}

export async function getOutreachItemById(id: string): Promise<OutreachItem | null> {
  const [row] = await db.select().from(outreachItems).where(eq(outreachItems.id, id)).limit(1);
  return row ?? null;
}

export type NewDraft = {
  leadId: string | null;
  targetHandle: string;
  targetName: string | null;
  targetUrl: string;
  message: string;
  taskId?: string | null;
};

/**
 * Inserts drafts, skipping any handle that is already in the queue (any status). Returns the rows
 * that were actually created.
 */
export async function insertDrafts(userId: number, drafts: NewDraft[]): Promise<OutreachItem[]> {
  const seen = new Set<string>();
  const rows = drafts
    .map((d) => ({
      userId,
      leadId: d.leadId,
      taskId: d.taskId ?? null,
      channel: "x",
      targetHandle: d.targetHandle.replace(/^@/, "").trim().toLowerCase(),
      targetName: d.targetName,
      targetUrl: d.targetUrl,
      message: d.message.trim().slice(0, 1_200),
      status: "draft",
    }))
    .filter((r) => {
      if (!r.targetHandle || !r.message) return false;
      if (seen.has(r.targetHandle)) return false;
      seen.add(r.targetHandle);
      return true;
    });
  if (!rows.length) return [];
  return db.insert(outreachItems).values(rows).onConflictDoNothing({ target: [outreachItems.userId, outreachItems.channel, outreachItems.targetHandle] }).returning();
}

/** Handles already present in the queue (used to skip re-drafting). */
export async function queuedHandles(userId: number): Promise<Set<string>> {
  const rows = await db.select({ handle: outreachItems.targetHandle }).from(outreachItems).where(eq(outreachItems.userId, userId));
  return new Set(rows.map((r) => r.handle.toLowerCase()));
}

/** Draft → queued. Only drafts (or failed/blocked items) can be approved. */
export async function approveOne(userId: number, id: string): Promise<boolean> {
  const [row] = await db
    .update(outreachItems)
    .set({ status: "queued", approvedAt: new Date(), error: null })
    .where(and(eq(outreachItems.id, id), eq(outreachItems.userId, userId), inArray(outreachItems.status, ["draft", "failed", "blocked"])))
    .returning({ id: outreachItems.id });
  return !!row;
}

export async function approveMany(userId: number, ids?: string[], opts: { createdBefore?: Date } = {}): Promise<number> {
  const base = [
    eq(outreachItems.userId, userId),
    inArray(outreachItems.status, ["draft", "failed", "blocked"]),
    ...(ids?.length ? [inArray(outreachItems.id, ids)] : []),
    ...(opts.createdBefore ? [lt(outreachItems.createdAt, opts.createdBefore)] : []),
  ];
  const rows = await db.update(outreachItems).set({ status: "queued", approvedAt: new Date(), error: null }).where(and(...base)).returning({ id: outreachItems.id });
  return rows.length;
}

export async function skipOne(userId: number, id: string): Promise<boolean> {
  const [row] = await db
    .update(outreachItems)
    .set({ status: "skipped", error: null })
    .where(and(eq(outreachItems.id, id), eq(outreachItems.userId, userId), inArray(outreachItems.status, ["draft", "queued", "failed", "blocked"])))
    .returning({ id: outreachItems.id });
  return !!row;
}

export async function editDraft(userId: number, id: string, message: string): Promise<boolean> {
  const clean = message.trim().slice(0, 1_200);
  if (!clean) return false;
  const [row] = await db
    .update(outreachItems)
    .set({ message: clean })
    .where(and(eq(outreachItems.id, id), eq(outreachItems.userId, userId), inArray(outreachItems.status, ["draft", "queued", "failed", "blocked"])))
    .returning({ id: outreachItems.id });
  return !!row;
}

/** Single-claim: only a queued item can move to sending, so a duplicate job cannot send twice. */
export async function claimForSend(id: string): Promise<OutreachItem | null> {
  const [row] = await db
    .update(outreachItems)
    .set({ status: "sending", error: null })
    .where(and(eq(outreachItems.id, id), eq(outreachItems.status, "queued")))
    .returning();
  return row ?? null;
}

export async function finishSend(id: string, status: OutreachStatus, opts: { error?: string | null } = {}): Promise<void> {
  await db
    .update(outreachItems)
    .set({ status, error: opts.error?.slice(0, 1_000) ?? null, sentAt: status === "sent" ? new Date() : null })
    .where(eq(outreachItems.id, id));
}

/** Number of DMs sent today (UTC day). */
export async function sentToday(userId: number): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const [row] = await db
    .select({ n: count() })
    .from(outreachItems)
    .where(and(eq(outreachItems.userId, userId), eq(outreachItems.status, "sent"), gte(outreachItems.sentAt, start)));
  return Number(row?.n ?? 0);
}

/** Oldest approved item, so one worker can chain to the next send when finished. */
export async function nextQueued(userId: number): Promise<OutreachItem | null> {
  const [row] = await db
    .select()
    .from(outreachItems)
    .where(and(eq(outreachItems.userId, userId), eq(outreachItems.status, "queued")))
    .orderBy(asc(outreachItems.createdAt))
    .limit(1);
  return row ?? null;
}

export async function hasSending(userId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: outreachItems.id })
    .from(outreachItems)
    .where(and(eq(outreachItems.userId, userId), eq(outreachItems.status, "sending")))
    .limit(1);
  return !!row;
}

/** A worker that dies mid-send must not block the queue forever. */
export async function expireStaleSends(): Promise<void> {
  await db
    .update(outreachItems)
    .set({ status: "failed", error: "The send timed out. Approve it again to retry." })
    .where(and(eq(outreachItems.status, "sending"), lt(outreachItems.approvedAt, new Date(Date.now() - 15 * 60_000))));
}

export async function outreachCounts(userId: number): Promise<Record<string, number>> {
  const rows = await db
    .select({ status: outreachItems.status, n: count() })
    .from(outreachItems)
    .where(eq(outreachItems.userId, userId))
    .groupBy(outreachItems.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
}

/** Marks a lead as contacted once its DM went out (best effort). */
export async function markLeadContacted(leadId: string | null): Promise<void> {
  if (!leadId) return;
  await db.execute(sql`update leads set status = 'contacted' where id = ${leadId} and status <> 'contacted'`).catch(() => {});
}
