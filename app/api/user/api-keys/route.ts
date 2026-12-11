import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { db, users } from "@/db";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

// In production, use proper encryption (e.g., lib/encryption.ts)
function encrypt(text: string): string {
  // Placeholder - in production use AES-GCM or similar
  return Buffer.from(text).toString("base64");
}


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

  const body = await req.json();
  const { provider, apiKey } = body;

  if (!provider || !apiKey) {
    return NextResponse.json({ error: "provider and apiKey required" }, { status: 400 });
  }

  const keys = { ...dbUser.apiKeys };
  keys[provider] = encrypt(apiKey);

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