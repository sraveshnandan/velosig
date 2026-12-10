import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  businesses,
  computers,
  db,
  integrations,
  leadRuns,
  leadSchedules,
  proRequests,
  users,
} from "@/db";
import { isAdminEmail } from "@/lib/admin";
import { getDbUser } from "@/lib/businesses";
import { stop as stopComputer } from "@/lib/computer/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AdminLogEntry = {
  id: string;
  action: string;
  target: string;
  actor: string;
  at: string;
};

const recentAdminLogs: AdminLogEntry[] = [];

function pushLog(action: string, target: string, actor: string) {
  recentAdminLogs.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    action,
    target,
    actor,
    at: new Date().toISOString(),
  });
  if (recentAdminLogs.length > 50) recentAdminLogs.length = 50;
}

async function verifyAdmin() {
  const user = await getDbUser();
  if (!user) return { error: "Unauthorized", status: 401 };
  if (!isAdminEmail(user.email)) return { error: "Forbidden", status: 403 };
  return { user };
}

export async function GET() {
  const auth = await verifyAdmin();
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  try {
    const [runRows, scheduleRows, computerRows, bizRows, userRows, aiIntRows, reviewedReqs] =
      await Promise.all([
        db.select().from(leadRuns).orderBy(desc(leadRuns.createdAt)).limit(60),
        db.select().from(leadSchedules).orderBy(desc(leadSchedules.createdAt)).limit(60),
        db.select().from(computers).orderBy(desc(computers.lastUsedAt)).limit(40),
        db.select({ id: businesses.id, name: businesses.name, status: businesses.status, error: businesses.error, updatedAt: businesses.updatedAt, userId: businesses.userId }).from(businesses).limit(200),
        db.select({ id: users.id, email: users.email, name: users.name, plan: users.plan }).from(users).limit(250),
        db.select({ userId: integrations.userId, provider: integrations.provider, enabled: integrations.enabled }).from(integrations).where(eq(integrations.category, "ai")).limit(250),
        db.select().from(proRequests).where(inArray(proRequests.status, ["approved", "rejected"])).orderBy(desc(proRequests.reviewedAt)).limit(20),
      ]);

    const bizMap = new Map(bizRows.map((b) => [b.id, b]));
    const userMap = new Map(userRows.map((u) => [u.id, u]));
    const byokUserIds = new Set(aiIntRows.filter((i) => i.enabled).map((i) => i.userId));

    const runs = runRows.map((r) => ({
      id: r.id,
      businessId: r.businessId,
      businessName: bizMap.get(r.businessId)?.name ?? "Unknown",
      userEmail: r.userId != null ? (userMap.get(r.userId)?.email ?? "—") : "—",
      status: r.status,
      mode: r.mode,
      trigger: r.trigger,
      leadsFound: r.leadsFound,
      error: r.error,
      createdAt: r.createdAt,
      startedAt: r.startedAt,
      finishedAt: r.finishedAt,
    }));

    const schedules = scheduleRows.map((s) => ({
      id: s.id,
      businessName: bizMap.get(s.businessId)?.name ?? "Unknown",
      userEmail: userMap.get(s.userId)?.email ?? "—",
      mode: s.mode,
      frequency: s.frequency,
      timeOfDay: s.timeOfDay,
      timezone: s.timezone,
      enabled: s.enabled,
      lastStatus: s.lastStatus,
      lastMessage: s.lastMessage,
      nextRunAt: s.nextRunAt,
    }));

    const activeComputers = computerRows.map((c) => ({
      id: c.id,
      computerId: c.computerId,
      userEmail: userMap.get(c.userId)?.email ?? "—",
      status: c.state,
      lastActiveAt: c.lastUsedAt,
    }));

    const errors = [
      ...runs
        .filter((r) => r.status === "failed" && r.error)
        .map((r) => ({
          id: `run:${r.id}`,
          kind: "Lead Run",
          title: `${r.businessName} (${r.mode})`,
          message: r.error!,
          userEmail: r.userEmail,
          at: r.finishedAt ?? r.createdAt,
        })),
      ...bizRows
        .filter((b) => b.status === "failed" && b.error)
        .map((b) => ({
          id: `biz:${b.id}`,
          kind: "Business Scan",
          title: b.name,
          message: b.error!,
          userEmail: b.userId != null ? (userMap.get(b.userId)?.email ?? "—") : "—",
          at: b.updatedAt,
        })),
      ...schedules
        .filter((s) => s.lastStatus === "failed" && s.lastMessage)
        .map((s) => ({
          id: `sched:${s.id}`,
          kind: "Schedule",
          title: s.businessName,
          message: s.lastMessage!,
          userEmail: s.userEmail,
          at: s.nextRunAt ?? new Date(),
        })),
    ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 30);

    const requestLogs: AdminLogEntry[] = reviewedReqs.map((rq) => ({
      id: `req:${rq.id}`,
      action: rq.status === "approved" ? "Approved Pro" : "Rejected Pro",
      target: `${rq.companyName} (${rq.userEmail})`,
      actor: auth.user!.email,
      at: new Date(rq.reviewedAt ?? rq.createdAt).toISOString(),
    }));

    const actionLog = [...recentAdminLogs, ...requestLogs]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 30);

    return Response.json({
      runs,
      schedules,
      computers: activeComputers,
      errors,
      costGuardrails: {
        totalUsers: userRows.length,
        byokUsers: byokUserIds.size,
        platformKeyUsers: Math.max(0, userRows.length - byokUserIds.size),
        runningComputers: activeComputers.filter((c) => c.status === "running").length,
      },
      actionLog,
    });
  } catch (err) {
    console.error("[admin/operations] Error loading operations:", err);
    return Response.json({ error: "Failed to load operations" }, { status: 500 });
  }
}

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("stop_run"), runId: z.string().uuid() }),
  z.object({ type: z.literal("toggle_schedule"), scheduleId: z.string().uuid(), enabled: z.boolean() }),
  z.object({ type: z.literal("stop_computer"), id: z.number().int().positive() }),
]);

export async function POST(request: Request) {
  const auth = await verifyAdmin();
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid action" }, { status: 400 });

  const data = parsed.data;
  try {
    if (data.type === "stop_run") {
      await db
        .update(leadRuns)
        .set({
          status: "failed",
          currentStep: "Stopped by admin",
          thinking: null,
          needsHuman: false,
          error: "Manually stopped by administrator.",
          finishedAt: new Date(),
        })
        .where(eq(leadRuns.id, data.runId));
      pushLog("Force-stopped run", data.runId, auth.user!.email);
      return Response.json({ ok: true });
    }

    if (data.type === "toggle_schedule") {
      await db
        .update(leadSchedules)
        .set({ enabled: data.enabled })
        .where(eq(leadSchedules.id, data.scheduleId));
      pushLog(data.enabled ? "Resumed schedule" : "Paused schedule", data.scheduleId, auth.user!.email);
      return Response.json({ ok: true });
    }

    if (data.type === "stop_computer") {
      const [comp] = await db.select().from(computers).where(eq(computers.id, data.id)).limit(1);
      if (!comp) return Response.json({ error: "Computer not found" }, { status: 404 });
      await stopComputer(comp.computerId).catch(() => {});
      await db.update(computers).set({ state: "stopped" }).where(eq(computers.id, comp.id));
      pushLog("Stopped Cloud Computer", comp.computerId, auth.user!.email);
      return Response.json({ ok: true });
    }
  } catch (err) {
    console.error("[admin/operations] Action failed:", err);
    return Response.json({ error: "Action failed" }, { status: 500 });
  }

  return Response.json({ error: "Unsupported action" }, { status: 400 });
}
