import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { getUsage } from "@/lib/plans";
import { getEffectivePlan, getTrialDaysRemaining, getAllFeatureLimits } from "@/lib/feature-flags";
import { NextResponse } from "next/server";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const usage = await getUsage(dbUser.id);
  const effectivePlan = getEffectivePlan(dbUser);
  const trialDaysLeft = getTrialDaysRemaining(dbUser);
  const featureLimits = getAllFeatureLimits(effectivePlan);

  return NextResponse.json({
    ...usage,
    effectivePlan,
    trialDaysLeft,
    isTrial: effectivePlan === "trial",
    featureLimits,
  });
}