import { redirect } from "next/navigation";
import { PageHeader, PageShell } from "@/components/app/page-placeholder";
import { ProLockPanel } from "@/components/app/pro-lock-panel";
import { ScheduleManager } from "@/components/app/schedule-manager";
import { getBusinessSwitcherData, getDbUser } from "@/lib/businesses";
import { getEffectivePlan, isFeatureEnabled } from "@/lib/feature-flags";
import { appwriteJobsConfig } from "@/lib/jobs/runner";
import { listSchedules } from "@/lib/jobs/scheduler";
import { PLANS } from "@/lib/plans";

export default async function SchedulesPage() {
  const user = await getDbUser();
  if (!user) redirect("/sign-in");

  if (!isFeatureEnabled("scheduledRuns", getEffectivePlan(user))) {
    return (
      <PageShell>
        <PageHeader
          title="Schedules"
          description="Choose when your agent searches and find fresh leads waiting in your workspace."
        />
        <ProLockPanel feature="scheduledRuns" />
      </PageShell>
    );
  }

  const [schedules, { businesses, activeId }] = await Promise.all([listSchedules(user.id), getBusinessSwitcherData(user.id)]);
  return (
    <PageShell>
      <ScheduleManager schedules={schedules} businesses={businesses} activeBusinessId={activeId}
        dailyLimit={PLANS.pro.runsPerDay} activeLimit={PLANS.pro.activeSchedules}
        localOnly={process.env.NODE_ENV !== "production" && !appwriteJobsConfig()} />
    </PageShell>
  );
}
