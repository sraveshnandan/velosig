import "server-only";
import { and, count, eq, gte, inArray, lt, sql, type SQL } from "drizzle-orm";
import { db, leadRuns, proRequests, users } from "@/db";
import { getEffectivePlan } from "@/lib/feature-flags";
export type User = typeof users.$inferSelect;

export const PLANS = {
  free: { name: "Free", runsPerDay: 2, leadsPerRun: 5, activeSchedules: 0, maxBusinesses: 3 },
  pro: { name: "Pro", runsPerDay: 10, leadsPerRun: null, activeSchedules: 5, maxBusinesses: null },
} as const;

export type Plan = keyof typeof PLANS;
export type PlanTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function getPlanConfig(plan: Plan) {
  return PLANS[plan as "free" | "pro"];
}

const configuredCeiling = Number(process.env.PRO_MAX_LEADS_PER_RUN);
export const PRO_MAX_LEADS_PER_RUN =
  Number.isSafeInteger(configuredCeiling) && configuredCeiling > 0 ? configuredCeiling : 100;

export type Usage = {
  plan: Plan;
  runsUsed: number;
  runsLimit: number;
  runsRemaining: number;
  resetsAt: string;
  leadsPerRunLimit: number | null;
};

export function getPlan(user: Pick<User, "plan" | "planTrialUntil">, now = new Date()): Plan {
  return getEffectivePlan(user, now) === "free" ? "free" : "pro";
}
export const leadCapFor = (plan: Plan) => getPlanConfig(plan).leadsPerRun;
export const canUseSchedules = (plan: Plan) => getPlanConfig(plan).activeSchedules > 0;
export const freeCapNotice = (cap: number) => `Free plan shows ${cap} leads per search. Upgrade to Pro for unlimited leads.`;

const quotaLocks = new Map<number, Promise<void>>();

export async function lockLeadQuota(_tx: PlanTransaction, userId: number) {
  void _tx;
  const prev = quotaLocks.get(userId) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((res) => {
    release = res;
  });
  quotaLocks.set(userId, prev.then(() => next));
  await prev;
  // Auto-release after a short window so subsequent transactions never deadlock
  setTimeout(release, 250);
}

const STALE_LEAD_RUN_MS = 7 * 60_000;

export async function expireStaleLeadRuns(
  scope: SQL,
  connection: typeof db | PlanTransaction = db,
  now = new Date()
) {
  await connection.update(leadRuns).set({
    status: "failed",
    error: "The run stopped unexpectedly (timed out). Please try again.",
    thinking: null,
    finishedAt: now,
  }).where(and(
    scope,
    inArray(leadRuns.status, ["queued", "running"]),
    sql`coalesce(${leadRuns.startedAt}, ${leadRuns.createdAt}) < ${new Date(now.getTime() - STALE_LEAD_RUN_MS).toISOString()}::timestamp`
  ));
}

export async function getUsage(userId: number, connection: typeof db | PlanTransaction = db, now = new Date()): Promise<Usage> {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  const reset = new Date(start);
  reset.setUTCDate(reset.getUTCDate() + 1);
  await expireStaleLeadRuns(eq(leadRuns.userId, userId), connection, now);
  const [result] = await connection.select({
    plan: users.plan,
    planTrialUntil: users.planTrialUntil,
    runsUsed: count(leadRuns.id),
  }).from(users).leftJoin(leadRuns, and(
    eq(leadRuns.userId, users.id),
    gte(leadRuns.createdAt, start),
    lt(leadRuns.createdAt, reset),
    inArray(leadRuns.status, ["queued", "running", "succeeded"])
  )).where(eq(users.id, userId)).groupBy(users.id);
  if (!result) throw new Error("User not found.");

  const plan = getPlan(result, now);
  const runsLimit = getPlanConfig(plan).runsPerDay;
  return {
    plan,
    runsUsed: result.runsUsed,
    runsLimit,
    runsRemaining: Math.max(0, runsLimit - result.runsUsed),
    resetsAt: reset.toISOString(),
    leadsPerRunLimit: leadCapFor(plan),
  };
}

export async function canStartRun(userId: number, connection?: PlanTransaction, now?: Date) {
  const usage = await getUsage(userId, connection, now);
  return { allowed: usage.runsRemaining > 0, usage };
}

export function quotaMessage(usage: Usage) {
  const minutes = Math.max(1, Math.ceil((Date.parse(usage.resetsAt) - Date.now()) / 60_000));
  const hours = Math.floor(minutes / 60);
  const time = hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
  const upgrade = usage.plan === "free" ? ` Upgrade to Pro for ${PLANS.pro.runsPerDay} a day.` : "";
  return `You've used ${usage.runsUsed} of ${usage.runsLimit} ${usage.plan} searches today. Resets in ${time}.${upgrade}`;
}

/** Whether the user has already submitted a Pro access request. */
export async function hasRequestedProAccess(userId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: proRequests.id })
    .from(proRequests)
    .where(eq(proRequests.userId, userId))
    .limit(1);
  return Boolean(row);
}

/** Grant a 7-day Pro trial to a user (admin action). */
export async function grantProTrial(userId: number, adminId: number) {
  const trialEnd = new Date();
  trialEnd.setUTCDate(trialEnd.getUTCDate() + 7);
  const current = await getUserWithTrial(userId);
  if (current?.planTrialUntil && current.planTrialUntil >= trialEnd) return;
  await db
    .update(users)
    .set({
      planTrialUntil: trialEnd,
      trialGrantedBy: adminId,
      planUpdatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

/** Revoke expired Pro trials (cron job). Returns count of revoked trials. */
export async function revokeExpiredTrials(): Promise<number> {
  const now = new Date();
  const result = await db
    .update(users)
    .set({
      planTrialUntil: null,
      trialGrantedBy: null,
      planUpdatedAt: now,
    })
    .where(and(eq(users.plan, "free"), lt(users.planTrialUntil, now)))
    .returning({ id: users.id });
  return result.length;
}

/** Get user with trial fields for feature flag checks. */
export async function getUserWithTrial(userId: number) {
  const [user] = await db
    .select({
      id: users.id,
      plan: users.plan,
      planTrialUntil: users.planTrialUntil,
      trialGrantedBy: users.trialGrantedBy,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user;
}
