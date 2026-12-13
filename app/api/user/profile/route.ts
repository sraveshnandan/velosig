import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { db, users } from "@/db";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  return NextResponse.json({
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    image: dbUser.image,
    plan: dbUser.plan,
    planTrialUntil: dbUser.planTrialUntil,
    trialGrantedBy: dbUser.trialGrantedBy,
    preferences: dbUser.preferences ?? {},
    connectedAccounts: Object.fromEntries(
      Object.entries(dbUser.connectedAccounts ?? {}).map(([platform, account]) => [platform, {
        handle: account.handle,
        connected: Boolean(account.accessToken),
      }])
    ),
  });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const body = await req.json();
  const { name, image } = body;

  const updateData: Partial<typeof dbUser> = {};
  if (typeof name === "string" && name.trim()) updateData.name = name.trim();
  if (typeof image === "string") updateData.image = image;

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  await db.update(users).set(updateData).where(eq(users.id, dbUser.id));
  revalidatePath("/settings");

  return NextResponse.json({ ok: true });
}
