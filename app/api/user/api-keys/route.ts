import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { db, users } from "@/db";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { encryptProviderSecret } from "@/lib/ai/provider-secrets";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  // Return keys with masked values for display
  const maskedKeys: Record<string, string> = {};
  for (const [key, value] of Object.entries(dbUser.apiKeys ?? {})) {
    maskedKeys[key] = value ? "••••••••" : "";
  }

  return NextResponse.json({ apiKeys: maskedKeys });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const provider = typeof body?.provider === "string" ? body.provider.trim() : "";
  const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";

  if (!provider || !apiKey || provider.length > 80 || apiKey.length > 4096) {
    return NextResponse.json({ error: "provider and apiKey required" }, { status: 400 });
  }

  const keys = { ...dbUser.apiKeys };
  keys[provider] = encryptProviderSecret(apiKey);

  await db.update(users).set({ apiKeys: keys }).where(eq(users.id, dbUser.id));
  revalidatePath("/settings");

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { searchParams } = new URL(req.url);
  const provider = searchParams.get("provider");

  if (!provider) {
    return NextResponse.json({ error: "provider query param required" }, { status: 400 });
  }

  const keys = { ...dbUser.apiKeys };
  delete keys[provider];

  await db.update(users).set({ apiKeys: keys }).where(eq(users.id, dbUser.id));
  revalidatePath("/settings");

  return NextResponse.json({ ok: true });
}
