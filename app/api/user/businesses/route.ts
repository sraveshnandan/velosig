import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { getBusinessSwitcherData, faviconUrl } from "@/lib/businesses";
import { canCreateBusiness, getEffectivePlan } from "@/lib/feature-flags";
import { NextResponse } from "next/server";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { businesses, activeId } = await getBusinessSwitcherData(dbUser.id);
  const effectivePlan = getEffectivePlan(dbUser);

  return NextResponse.json({
    businesses: businesses.map((b) => ({
      id: b.id,
      name: b.name,
      website: b.website,
      favicon: faviconUrl(b.website),
    })),
    activeId,
    canCreateBusiness: canCreateBusiness(effectivePlan, businesses.length),
    maxBusinesses: getEffectivePlan(dbUser) === "free" ? 3 : "unlimited",
  });
}