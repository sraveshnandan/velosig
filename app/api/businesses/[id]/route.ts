import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { db, businesses } from "@/db";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { id } = await params;

  const [business] = await db
    .select()
    .from(businesses)
    .where(and(eq(businesses.id, id), eq(businesses.userId, dbUser.id)))
    .limit(1);

  if (!business) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }

  return NextResponse.json(business);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { id } = await params;
  const body = await req.json();

  const [existing] = await db
    .select()
    .from(businesses)
    .where(and(eq(businesses.id, id), eq(businesses.userId, dbUser.id)))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }

  // Only allow updating certain fields
  const allowedFields = ["name", "website", "description", "logoUrl", "faviconUrl", "socialLinks", "settings"];
  const updateData: Record<string, unknown> = {};

  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      updateData[field] = body[field];
    }
  }

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  // Validate website if provided
  if (updateData.website) {
    try {
      new URL(updateData.website as string);
    } catch {
      return NextResponse.json({ error: "Invalid website URL" }, { status: 400 });
    }
  }

  await db
    .update(businesses)
    .set(updateData)
    .where(and(eq(businesses.id, id), eq(businesses.userId, dbUser.id)));

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}