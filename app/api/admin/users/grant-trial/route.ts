import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { isAdminEmail } from "@/lib/admin";
import { grantProTrial } from "@/lib/plans";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  const dbUser = await getDbUser();
  if (!user || !dbUser || !isAdminEmail(user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { userId } = body;

  if (!userId || typeof userId !== "number") {
    return NextResponse.json({ error: "userId (number) required" }, { status: 400 });
  }

  await grantProTrial(userId, dbUser.id);

  return NextResponse.json({ ok: true });
}