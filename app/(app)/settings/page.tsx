import { Metadata } from "next";
import { SettingsClient } from "./settings-client";
import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { getBusinessSwitcherData } from "@/lib/businesses";
import { getUsage } from "@/lib/plans";
import { getEffectivePlan, getTrialDaysRemaining } from "@/lib/feature-flags";
import { listConnections } from "@/lib/computer/store";

export const metadata: Metadata = {
  title: "Settings | Scout",
  description: "Manage your account, businesses, API keys, and preferences",
};

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) {
    return null; // Will redirect in layout
  }

  const dbUser = await getDbUser();
  const [{ businesses, activeId }, usage, connections] = dbUser
    ? await Promise.all([
        getBusinessSwitcherData(dbUser.id),
        getUsage(dbUser.id),
        listConnections(dbUser.id),
      ])
    : [{ businesses: [], activeId: null }, null, []];
  const connectedCount = connections.filter((c) => c.status === "connected").length;

  const effectivePlan = dbUser ? getEffectivePlan(dbUser) : "free";
  const trialDaysLeft = dbUser ? getTrialDaysRemaining(dbUser) : 0;

  const featureLimits: Record<string, number | boolean | "unlimited"> = {
    dailySearches: effectivePlan === "free" ? 2 : "unlimited",
    leadsPerSearch: effectivePlan === "free" ? 5 : "unlimited",
    deepSearch: effectivePlan !== "free",
    competitorTracking: effectivePlan !== "free",
    scheduledRuns: effectivePlan === "free" ? 0 : effectivePlan === "pro" ? 10 : 3,
    pipelineSync: effectivePlan !== "free",
    alerts: effectivePlan !== "free",
    maxBusinesses: effectivePlan === "free" ? 3 : "unlimited",
  };

  return (
    <SettingsClient
      user={{
        id: dbUser?.id ?? 0,
        name: dbUser?.name ?? null,
        email: user.email,
        image: dbUser?.image ?? null,
        plan: dbUser?.plan ?? "free",
        planTrialUntil: dbUser?.planTrialUntil ?? null,
        // Only send presence metadata to the browser. Stored credential material stays server-side.
        apiKeys: Object.fromEntries(Object.keys(dbUser?.apiKeys ?? {}).map((provider) => [provider, "configured"])),
      }}
      connectedCount={connectedCount}
      businesses={businesses}
      activeBusinessId={activeId}
      effectivePlan={effectivePlan}
      trialDaysLeft={trialDaysLeft}
      usage={usage}
      featureLimits={featureLimits}
    />
  );
}
