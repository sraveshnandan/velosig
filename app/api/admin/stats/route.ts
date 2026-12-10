import { count, eq, gte, sql } from "drizzle-orm";
import { db, users, businesses, leadRuns, leads, leadSchedules, proRequests, computers, socialConnections, integrations, pipelines, outreachLogs, leadAlerts, outreachItems, agentTasks } from "@/db";
import { isAdminEmail } from "@/lib/admin";
import { getDbUser } from "@/lib/businesses";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function verifyAdmin() {
  const user = await getDbUser();
  if (!user) return { error: "Unauthorized", status: 401 };
  if (!isAdminEmail(user.email)) return { error: "Forbidden", status: 403 };
  return { user };
}

export async function GET() {
  const auth = await verifyAdmin();
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  try {
    const [
      // User metrics
      totalUsers,
      newUsersToday,
      newUsersWeek,
      newUsersMonth,
      freeUsers,
      proUsers,
      usersByProvider,
      activeUsersToday,
      activeUsersWeek,

      // Business metrics
      totalBusinesses,
      readyBusinesses,
      pendingBusinesses,
      failedBusinesses,
      businessesWithRuns,

      // Pro requests
      pendingProRequests,
      approvedProRequests,
      rejectedProRequests,

      // Lead runs
      totalRuns,
      runsToday,
      runsWeek,
      runsByStatus,
      runsByMode,
      runsByTrigger,
      avgLeadsPerRun,
      runSuccessData,

      // Leads
      totalLeads,
      leadsToday,
      leadsWeek,
      hotLeads,
      leadsWithEmail,
      leadsByPlatform,
      leadsBySource,
      avgFitScore,
      avgIntentScore,

      // Schedules
      totalSchedules,
      enabledSchedules,
      schedulesByFrequency,

      // Cloud computers
      totalComputers,
      runningComputers,

      // Social connections
      connectedSocials,
      socialByPlatform,

      // Integrations
      totalIntegrations,
      integrationsByProvider,

      // Pipelines & Outreach
      totalPipelines,
      totalOutreachLogs,
      outreachByStatus,
      outreachByChannel,

      // Alerts
      totalAlerts,
      enabledAlerts,

      // Outreach queue
      pendingOutreachItems,
      outreachItemsByStatus,

      // Agent tasks
      totalAgentTasks,
      agentTasksByStatus,
    ] = await Promise.all([
      // Users
      db.select({ count: count() }).from(users),
      db.select({ count: count() }).from(users).where(gte(users.createdAt, dayAgo)),
      db.select({ count: count() }).from(users).where(gte(users.createdAt, weekAgo)),
      db.select({ count: count() }).from(users).where(gte(users.createdAt, monthAgo)),
      db.select({ count: count() }).from(users).where(eq(users.plan, "free")),
      db.select({ count: count() }).from(users).where(eq(users.plan, "pro")),
      db.select({ provider: users.provider, count: count() }).from(users).groupBy(users.provider),
      db.select({ count: count() }).from(users).where(gte(users.lastSignInAt, dayAgo)),
      db.select({ count: count() }).from(users).where(gte(users.lastSignInAt, weekAgo)),

      // Businesses
      db.select({ count: count() }).from(businesses),
      db.select({ count: count() }).from(businesses).where(eq(businesses.status, "ready")),
      db.select({ count: count() }).from(businesses).where(eq(businesses.status, "pending")),
      db.select({ count: count() }).from(businesses).where(eq(businesses.status, "failed")),
      db.select({ count: sql<number>`COUNT(DISTINCT ${businesses.id})` }).from(businesses).innerJoin(leadRuns, eq(leadRuns.businessId, businesses.id)),

      // Pro requests
      db.select({ count: count() }).from(proRequests).where(eq(proRequests.status, "pending")),
      db.select({ count: count() }).from(proRequests).where(eq(proRequests.status, "approved")),
      db.select({ count: count() }).from(proRequests).where(eq(proRequests.status, "rejected")),

      // Lead runs
      db.select({ count: count() }).from(leadRuns),
      db.select({ count: count() }).from(leadRuns).where(gte(leadRuns.createdAt, dayAgo)),
      db.select({ count: count() }).from(leadRuns).where(gte(leadRuns.createdAt, weekAgo)),
      db.select({ status: leadRuns.status, count: count() }).from(leadRuns).groupBy(leadRuns.status),
      db.select({ mode: leadRuns.mode, count: count() }).from(leadRuns).groupBy(leadRuns.mode),
      db.select({ trigger: leadRuns.trigger, count: count() }).from(leadRuns).groupBy(leadRuns.trigger),
      db.select({ avg: sql<number>`AVG(${leadRuns.leadsFound})` }).from(leadRuns).where(eq(leadRuns.status, "succeeded")),
      db.select({ 
        succeeded: sql<number>`COUNT(*) FILTER (WHERE status = 'succeeded')`,
        total: sql<number>`COUNT(*)`
      }).from(leadRuns),

      // Leads
      db.select({ count: count() }).from(leads),
      db.select({ count: count() }).from(leads).where(gte(leads.createdAt, dayAgo)),
      db.select({ count: count() }).from(leads).where(gte(leads.createdAt, weekAgo)),
      db.select({ count: count() }).from(leads).where(sql`${leads.score} >= 80`),
      db.select({ count: count() }).from(leads).where(sql`${leads.email} IS NOT NULL`),
      db.select({ platform: leads.platform, count: count() }).from(leads).groupBy(leads.platform),
      db.select({ source: leads.source, count: count() }).from(leads).groupBy(leads.source),
      db.select({ avg: sql<number>`AVG(${leads.fitScore})` }).from(leads),
      db.select({ avg: sql<number>`AVG(${leads.intentScore})` }).from(leads),

      // Schedules
      db.select({ count: count() }).from(leadSchedules),
      db.select({ count: count() }).from(leadSchedules).where(eq(leadSchedules.enabled, true)),
      db.select({ frequency: leadSchedules.frequency, count: count() }).from(leadSchedules).groupBy(leadSchedules.frequency),

      // Cloud computers
      db.select({ count: count() }).from(computers),
      db.select({ count: count() }).from(computers).where(eq(computers.state, "running")),

      // Social connections
      db.select({ count: count() }).from(socialConnections).where(eq(socialConnections.status, "connected")),
      db.select({ platform: socialConnections.platform, count: count() }).from(socialConnections).where(eq(socialConnections.status, "connected")).groupBy(socialConnections.platform),

      // Integrations
      db.select({ count: count() }).from(integrations).where(eq(integrations.enabled, true)),
      db.select({ provider: integrations.provider, count: count() }).from(integrations).where(eq(integrations.enabled, true)).groupBy(integrations.provider),

      // Pipelines & Outreach
      db.select({ count: count() }).from(pipelines).where(eq(pipelines.enabled, true)),
      db.select({ count: count() }).from(outreachLogs),
      db.select({ status: outreachLogs.status, count: count() }).from(outreachLogs).groupBy(outreachLogs.status),
      db.select({ channel: outreachLogs.channel, count: count() }).from(outreachLogs).groupBy(outreachLogs.channel),

      // Alerts
      db.select({ count: count() }).from(leadAlerts),
      db.select({ count: count() }).from(leadAlerts).where(eq(leadAlerts.enabled, true)),

      // Outreach queue
      db.select({ count: count() }).from(outreachItems).where(eq(outreachItems.status, "draft")),
      db.select({ status: outreachItems.status, count: count() }).from(outreachItems).groupBy(outreachItems.status),

      // Agent tasks
      db.select({ count: count() }).from(agentTasks),
      db.select({ status: agentTasks.status, count: count() }).from(agentTasks).groupBy(agentTasks.status),
    ]);

    // Type assertions for groupBy results
    const typedOutreachByStatus = outreachByStatus as { status: string; count: number }[];
    const typedOutreachByChannel = outreachByChannel as { channel: string; count: number }[];
    const typedOutreachItemsByStatus = outreachItemsByStatus as { status: string; count: number }[];
    const typedAgentTasksByStatus = agentTasksByStatus as { status: string; count: number }[];

    const successRate = runSuccessData[0]?.total 
      ? ((Number(runSuccessData[0].succeeded) / Number(runSuccessData[0].total)) * 100).toFixed(1)
      : "0";

    return Response.json({
      users: {
        total: totalUsers[0]?.count ?? 0,
        newToday: newUsersToday[0]?.count ?? 0,
        newWeek: newUsersWeek[0]?.count ?? 0,
        newMonth: newUsersMonth[0]?.count ?? 0,
        free: freeUsers[0]?.count ?? 0,
        pro: proUsers[0]?.count ?? 0,
        byProvider: usersByProvider.reduce((acc, r) => ({ ...acc, [r.provider]: r.count }), {}),
        activeToday: activeUsersToday[0]?.count ?? 0,
        activeWeek: activeUsersWeek[0]?.count ?? 0,
      },
      businesses: {
        total: totalBusinesses[0]?.count ?? 0,
        ready: readyBusinesses[0]?.count ?? 0,
        pending: pendingBusinesses[0]?.count ?? 0,
        failed: failedBusinesses[0]?.count ?? 0,
        withRuns: businessesWithRuns[0]?.count ?? 0,
      },
      proRequests: {
        pending: pendingProRequests[0]?.count ?? 0,
        approved: approvedProRequests[0]?.count ?? 0,
        rejected: rejectedProRequests[0]?.count ?? 0,
      },
      runs: {
        total: totalRuns[0]?.count ?? 0,
        today: runsToday[0]?.count ?? 0,
        week: runsWeek[0]?.count ?? 0,
        byStatus: runsByStatus.reduce((acc, r) => ({ ...acc, [r.status]: r.count }), {}),
        byMode: runsByMode.reduce((acc, r) => ({ ...acc, [r.mode]: r.count }), {}),
        byTrigger: runsByTrigger.reduce((acc, r) => ({ ...acc, [r.trigger]: r.count }), {}),
        avgLeadsPerRun: Number(avgLeadsPerRun[0]?.avg ?? 0).toFixed(1),
        successRate,
      },
      leads: {
        total: totalLeads[0]?.count ?? 0,
        today: leadsToday[0]?.count ?? 0,
        week: leadsWeek[0]?.count ?? 0,
        hot: hotLeads[0]?.count ?? 0,
        withEmail: leadsWithEmail[0]?.count ?? 0,
        byPlatform: leadsByPlatform.reduce((acc, r) => ({ ...acc, [r.platform]: r.count }), {}),
        bySource: leadsBySource.reduce((acc, r) => ({ ...acc, [r.source]: r.count }), {}),
        avgFitScore: Number(avgFitScore[0]?.avg ?? 0).toFixed(1),
        avgIntentScore: Number(avgIntentScore[0]?.avg ?? 0).toFixed(1),
      },
      schedules: {
        total: totalSchedules[0]?.count ?? 0,
        enabled: enabledSchedules[0]?.count ?? 0,
        byFrequency: schedulesByFrequency.reduce((acc, r) => ({ ...acc, [r.frequency]: r.count }), {}),
      },
      computers: {
        total: totalComputers[0]?.count ?? 0,
        running: runningComputers[0]?.count ?? 0,
      },
      social: {
        connected: connectedSocials[0]?.count ?? 0,
        byPlatform: socialByPlatform.reduce((acc, r) => ({ ...acc, [r.platform]: r.count }), {}),
      },
      integrations: {
        total: totalIntegrations[0]?.count ?? 0,
        byProvider: integrationsByProvider.reduce((acc, r) => ({ ...acc, [r.provider]: r.count }), {}),
      },
      pipelines: {
        total: totalPipelines[0]?.count ?? 0,
      },
      outreach: {
        totalLogs: totalOutreachLogs[0]?.count ?? 0,
        byStatus: typedOutreachByStatus.reduce((acc, r) => ({ ...acc, [r.status]: r.count }), {}),
        byChannel: typedOutreachByChannel.reduce((acc, r) => ({ ...acc, [r.channel]: r.count }), {}),
        queueByStatus: typedOutreachItemsByStatus.reduce((acc, r) => ({ ...acc, [r.status]: r.count }), {}),
        pending: pendingOutreachItems[0]?.count ?? 0,
      },
      alerts: {
        total: totalAlerts[0]?.count ?? 0,
        enabled: enabledAlerts[0]?.count ?? 0,
      },
      agentTasks: {
        total: totalAgentTasks[0]?.count ?? 0,
        byStatus: typedAgentTasksByStatus.reduce((acc, r) => ({ ...acc, [r.status]: r.count }), {}),
      },
    });
  } catch (e) {
    console.error("Admin stats error:", e);
    return Response.json({ error: "Failed to fetch stats" }, { status: 500 });
  }
}