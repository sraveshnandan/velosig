import { redirect } from "next/navigation";
import { PageHeader, PageShell } from "@/components/app/page-placeholder";
import { AlertsManager } from "@/components/app/alerts-manager";
import { ProLockPanel } from "@/components/app/pro-lock-panel";
import { getBusinessSwitcherData, getDbUser } from "@/lib/businesses";
import { getEffectivePlan, isFeatureEnabled } from "@/lib/feature-flags";
import { db, leadAlerts } from "@/db";
import { eq } from "drizzle-orm";

export default async function AlertsPage() {
  const user = await getDbUser();
  if (!user) redirect("/sign-in");

  if (!isFeatureEnabled("alerts", getEffectivePlan(user))) {
    return (
      <PageShell>
        <PageHeader
          title="Speed-to-Lead Webhook Alerts"
          description="Instant Slack and Discord alerts dispatched the exact moment an intent-qualified prospect (Score ≥ 80) is discovered."
        />
        <ProLockPanel feature="alerts" />
      </PageShell>
    );
  }

  const [{ businesses, activeId }, alerts] = await Promise.all([
    getBusinessSwitcherData(user.id),
    db.select().from(leadAlerts).where(eq(leadAlerts.userId, user.id)).orderBy(leadAlerts.createdAt),
  ]);

  return (
    <PageShell>
      <PageHeader
        title="Speed-to-Lead Webhook Alerts"
        description="Instant Slack and Discord alerts dispatched the exact moment an intent-qualified prospect (Score ≥ 80) is discovered."
      />
      <AlertsManager
        initialAlerts={alerts}
        businesses={businesses}
        activeBusinessId={activeId}
      />
    </PageShell>
  );
}
