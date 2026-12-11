import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin";
import { revokeExpiredTrials } from "@/lib/plans";
import { NextResponse } from "next/server";

export async function POST() {
  // Allow both admin users and cron job (via secret)
  const authHeader = process.env.CRON_SECRET;
  const headersList = await headers();
  const providedSecret = headersList.get("authorization")?.replace("Bearer ", "");

  if (authHeader && providedSecret === authHeader) {
    // Valid cron secret - proceed
  } else {
    // Fall back to admin check
    const user = await getCurrentUser();
    if (!user || !isAdminEmail(user.email)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const revokedCount = await revokeExpiredTrials();

  return NextResponse.json({ ok: true, revokedCount });
}