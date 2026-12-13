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

  const connectedAccounts = Object.fromEntries(
    Object.entries(dbUser.connectedAccounts ?? {}).map(([platform, account]) => [platform, {
      handle: account.handle,
      connected: Boolean(account.accessToken),
    }])
  );
  return NextResponse.json({ connectedAccounts });
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { searchParams } = new URL(req.url);
  const platform = searchParams.get("platform");

  if (!platform) {
    return NextResponse.json({ error: "platform query param required" }, { status: 400 });
  }

  const accounts = { ...dbUser.connectedAccounts };
  delete accounts[platform];

  await db.update(users).set({ connectedAccounts: accounts }).where(eq(users.id, dbUser.id));
  revalidatePath("/settings");

  return NextResponse.json({ ok: true });
}
