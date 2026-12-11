import "server-only";
import { randomUUID } from "node:crypto";
import { CronExpressionParser } from "cron-parser";
import { and, count, desc, eq, gte, ne } from "drizzle-orm";
import { businesses, db, leadScheduleDeliveries, leadSchedules, users, type LeadSchedule } from "@/db";
import { computersConfigured } from "@/lib/computer/client";
import { connectedPlatforms, getComputerRow } from "@/lib/computer/store";
import { startLeadRun } from "@/lib/jobs/runner";
import { createLeadRun, getActiveRun } from "@/lib/leads";
import { canUseSchedules, lockLeadQuota, PLANS, type Plan, type PlanTransaction } from "@/lib/plans";
import { getEffectivePlan } from "@/lib/feature-flags";
import { scheduleSchema, type ScheduleInput } from "@/lib/schedule-schema";

export class ScheduleError extends Error {}

const duplicateMessage = "This business already has a schedule at that time and frequency.";
const deepFallbackNotice = "No cloud computer with connected socials is available. Showing quick-search web results.";

function scheduleFields(input: ScheduleInput) {
  const [hour, minute] = input.timeOfDay.split(":").map(Number);
  const day = input.frequency === "weekly" ? input.dayOfWeek : input.frequency === "weekdays" ? "1-5" : "*";
  return { ...input, cron: `${minute} ${hour} * * ${day}` };
}

function nextRun(schedule: Pick<LeadSchedule, "cron" | "timezone" | "enabled">, currentDate = new Date()) {
  return schedule.enabled
    ? CronExpressionParser.parse(schedule.cron, { tz: schedule.timezone, currentDate }).next().toDate()
    : null;
}

async function scheduleChange<T>(userId: number, change: (tx: PlanTransaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    await lockLeadQuota(tx, userId);
    return change(tx);
  });
}

async function ownerPlan(tx: PlanTransaction, userId: number) {
  const [user] = await tx
    .select({ plan: users.plan, planTrialUntil: users.planTrialUntil })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) throw new ScheduleError("Account not found.");
  // An active trial gets Pro-level schedules, matching the feature-flag table.
  return getEffectivePlan(user) === "free" ? "free" : "pro";
}

async function requirePro(tx: PlanTransaction, userId: number) {
  const plan = await ownerPlan(tx, userId);
  if (!canUseSchedules(plan)) throw new ScheduleError("Scheduled searches require Pro.");
  return plan;
}

async function requireActiveSlot(tx: PlanTransaction, userId: number, plan: Plan) {
  const [{ active }] = await tx.select({ active: count() }).from(leadSchedules)
    .where(and(eq(leadSchedules.userId, userId), eq(leadSchedules.enabled, true)));
  const limit = PLANS[plan].activeSchedules;
  if (active >= limit) throw new ScheduleError(`You can have up to ${limit} enabled schedules. Pause one to continue.`);
}

async function ownedSchedule(tx: PlanTransaction, userId: number, id: string) {
  const [row] = await tx.select({ schedule: leadSchedules, businessStatus: businesses.status })
    .from(leadSchedules).innerJoin(businesses, eq(businesses.id, leadSchedules.businessId))
    .where(and(eq(leadSchedules.id, id), eq(leadSchedules.userId, userId), eq(businesses.userId, userId)));
  return row;
}

async function validateTarget(tx: PlanTransaction, userId: number, target: ReturnType<typeof scheduleFields>, id?: string) {
  const [business] = await tx.select({ id: businesses.id }).from(businesses).where(and(
    eq(businesses.id, target.businessId), eq(businesses.userId, userId), eq(businesses.status, "ready")
  ));
  if (!business) throw new ScheduleError("Choose a business that is ready to search.");
  const [duplicate] = await tx.select({ id: leadSchedules.id }).from(leadSchedules).where(and(
    eq(leadSchedules.businessId, target.businessId), eq(leadSchedules.cron, target.cron), id ? ne(leadSchedules.id, id) : undefined
  ));
  if (duplicate) throw new ScheduleError(duplicateMessage);
}

export async function createSchedule(userId: number, input: ScheduleInput) {
  const target = scheduleFields(scheduleSchema.parse(input));
  return scheduleChange(userId, async (tx) => {
    const plan = await requirePro(tx, userId);
    await requireActiveSlot(tx, userId, plan);
    await validateTarget(tx, userId, target);
    await tx.insert(leadSchedules).values({
      ...target,
      userId,
      nextRunAt: nextRun({ ...target, enabled: true }),
    });
  });
}

export async function updateSchedule(userId: number, id: string, input: ScheduleInput) {
  const target = scheduleFields(scheduleSchema.parse(input));
  return scheduleChange(userId, async (tx) => {
    await requirePro(tx, userId);
    const owned = await ownedSchedule(tx, userId, id);
    if (!owned) throw new ScheduleError("Schedule not found.");
    const { schedule } = owned;
    await validateTarget(tx, userId, target, id);
    await tx.update(leadSchedules).set({
      ...target,
      nextRunAt: nextRun({ ...target, enabled: schedule.enabled }),
      ...(target.businessId !== schedule.businessId ? { lastRunId: null, lastRunAt: null, lastStatus: null, lastMessage: null } : {}),
    }).where(eq(leadSchedules.id, id));
  });
}

async function setEnabled(tx: PlanTransaction, schedule: LeadSchedule, enabled: boolean) {
  const next = nextRun({ ...schedule, enabled });
  await tx.update(leadSchedules).set({ enabled, nextRunAt: next }).where(eq(leadSchedules.id, schedule.id));
}

export async function toggleSchedule(userId: number, id: string, enabled: boolean) {
  return scheduleChange(userId, async (tx) => {
    const plan = await requirePro(tx, userId);
    const owned = await ownedSchedule(tx, userId, id);
    if (!owned) throw new ScheduleError("Schedule not found.");
    if (owned.schedule.enabled === enabled) return;
    if (enabled) {
      if (owned.businessStatus !== "ready") throw new ScheduleError("This business is unavailable.");
      await requireActiveSlot(tx, userId, plan);
    }
    await setEnabled(tx, owned.schedule, enabled);
  });
}

export async function deleteSchedule(userId: number, id: string) {
  return scheduleChange(userId, async (tx) => {
    await requirePro(tx, userId);
    const owned = await ownedSchedule(tx, userId, id);
    if (!owned) throw new ScheduleError("Schedule not found.");
    await tx.delete(leadSchedules).where(eq(leadSchedules.id, owned.schedule.id));
  });
}

export async function discardOwnedBusiness(userId: number, businessId: string) {
  return scheduleChange(userId, async (tx) => {
    const [owned] = await tx.select({ id: businesses.id }).from(businesses)
      .where(and(eq(businesses.id, businessId), eq(businesses.userId, userId)));
    if (!owned) return;
    await tx.delete(leadSchedules).where(and(eq(leadSchedules.businessId, businessId), eq(leadSchedules.userId, userId)));
    await tx.delete(businesses).where(eq(businesses.id, businessId));
  });
}

export async function setUserPlan(userId: number, plan: Plan) {
  // TODO: Call this from a verified Stripe subscription webhook when payments are wired up.
  return scheduleChange(userId, async (tx) => {
    const [current] = await tx.select({ plan: users.plan }).from(users).where(eq(users.id, userId));
    if (!current) throw new ScheduleError("Account not found.");
    if (current.plan === plan) return;
    await tx.update(users).set({ plan, planUpdatedAt: new Date() }).where(eq(users.id, userId));
    if (canUseSchedules(plan)) return;
    const enabled = await tx.select().from(leadSchedules)
      .where(and(eq(leadSchedules.userId, userId), eq(leadSchedules.enabled, true)));
    await Promise.all(enabled.map((schedule) => setEnabled(tx, schedule, false)));
  });
}

export function planToggleAllowed() {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_PLAN_TOGGLE === "true";
}

export async function listSchedules(userId: number) {
  return db.select({
    id: leadSchedules.id, businessId: leadSchedules.businessId, businessName: businesses.name,
    mode: leadSchedules.mode, searchScope: leadSchedules.searchScope, frequency: leadSchedules.frequency, timeOfDay: leadSchedules.timeOfDay,
    dayOfWeek: leadSchedules.dayOfWeek, timezone: leadSchedules.timezone, enabled: leadSchedules.enabled,
    lastRunId: leadSchedules.lastRunId, lastRunAt: leadSchedules.lastRunAt, lastStatus: leadSchedules.lastStatus,
    lastMessage: leadSchedules.lastMessage, nextRunAt: leadSchedules.nextRunAt,
  }).from(leadSchedules).innerJoin(businesses, eq(businesses.id, leadSchedules.businessId))
    .where(and(eq(leadSchedules.userId, userId), eq(businesses.userId, userId)))
    .orderBy(desc(leadSchedules.createdAt));
}

export type ScheduleListItem = Awaited<ReturnType<typeof listSchedules>>[number];
type RunRequest = { source: "manual"; userId: number } | { source: "cloud"; deliveryId: string | null };

async function recordDelivery(tx: PlanTransaction, scheduleId: string, deliveryId: string | null, now: Date) {
  const [recent] = await tx.select({ id: leadScheduleDeliveries.id }).from(leadScheduleDeliveries)
    .where(and(eq(leadScheduleDeliveries.scheduleId, scheduleId),
      gte(leadScheduleDeliveries.receivedAt, new Date(now.getTime() - 5 * 60_000)))).limit(1);
  if (recent) return false;
  const [recorded] = await tx.insert(leadScheduleDeliveries)
    .values({ id: deliveryId ? `cloud:${deliveryId}` : `local:${randomUUID()}`, scheduleId, receivedAt: now })
    .onConflictDoNothing().returning({ id: leadScheduleDeliveries.id });
  return !!recorded;
}

export async function runScheduledSearch(id: string, request: RunRequest) {
  const manuallyRequested = request.source === "manual";
  const userId = manuallyRequested ? request.userId : (
    await db.select({ userId: leadSchedules.userId }).from(leadSchedules).where(eq(leadSchedules.id, id))
  )[0]?.userId;
  if (!userId) return { status: "ignored" } as const;

  const outcome = await scheduleChange(userId, async (tx) => {
    const owned = await ownedSchedule(tx, userId, id);
    if (manuallyRequested) await requirePro(tx, userId);
    if (!owned || (!owned.schedule.enabled && !manuallyRequested)) return { status: "ignored" } as const;
    const { schedule, businessStatus } = owned;
    const now = new Date();
    if (!manuallyRequested && !(await recordDelivery(tx, id, request.deliveryId, now))) return { status: "ignored" } as const;

    async function record(status: NonNullable<LeadSchedule["lastStatus"]>, message: string | null, runId?: string) {
      await tx.update(leadSchedules).set({
        lastStatus: status, lastMessage: message, lastRunAt: now, lastRunId: runId ?? null,
        nextRunAt: nextRun(schedule, now),
      }).where(eq(leadSchedules.id, id));
      return { status, message, runId };
    }

    if (!canUseSchedules(await ownerPlan(tx, userId))) {
      const result = await record("failed", "This schedule was paused because the account no longer has Pro.");
      await setEnabled(tx, schedule, false);
      return result;
    }
    if (businessStatus !== "ready") return record("failed", "This business is unavailable.");
    const active = await getActiveRun(schedule.businessId, tx);
    if (active) return record("skipped_active", "A search is already running for this business.", active.id);

    const useQuickFallback = schedule.mode === "deep" && (
      !computersConfigured() || !(await getComputerRow(userId, tx)) || !(await connectedPlatforms(userId, tx)).length
    );
    const result = await createLeadRun({
      userId, businessId: schedule.businessId, trigger: "schedule", scheduleId: id,
      mode: useQuickFallback ? "quick" : schedule.mode,
      searchScope: schedule.searchScope,
      notice: useQuickFallback ? deepFallbackNotice : undefined,
    }, tx);
    if (result.kind === "quota") return record("skipped_quota", "Daily limit reached. Scheduled search skipped.");
    if (result.kind === "active") return record("skipped_active", "A search is already running for this business.", result.runId);
    if (result.kind !== "created") return record("failed", "This schedule is unavailable.");
    return record("started", useQuickFallback ? deepFallbackNotice : null, result.runId);
  });

  if (outcome.status === "started" && outcome.runId) {
    try {
      await startLeadRun(outcome.runId);
    } catch (error) {
      console.error("[schedules] Lead run could not start", error);
      const message = "The lead agent could not start.";
      await db.update(leadSchedules).set({ lastStatus: "failed", lastMessage: message })
        .where(and(eq(leadSchedules.id, id), eq(leadSchedules.lastRunId, outcome.runId), eq(leadSchedules.lastStatus, "started")));
      return { ...outcome, status: "failed" as const, message };
    }
  }
  return outcome;
}
