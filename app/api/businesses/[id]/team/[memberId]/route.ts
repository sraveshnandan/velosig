import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { db, businesses, businessMembers } from "@/db";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; memberId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { id, memberId } = await params;
  const body = await req.json();
  const { role } = body;

  if (!role || !["owner", "admin", "member"].includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  // Check if user owns the business
  const [business] = await db
    .select()
    .from(businesses)
    .where(and(eq(businesses.id, id), eq(businesses.userId, dbUser.id)))
    .limit(1);

  if (!business) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }

  // Check if member exists
  const [member] = await db
    .select()
    .from(businessMembers)
    .where(and(eq(businessMembers.id, memberId), eq(businessMembers.businessId, id)))
    .limit(1);

  if (!member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  // Prevent removing owner role from the business owner
  if (member.userId === dbUser.id && role !== "owner") {
    return NextResponse.json({ error: "Cannot change your own role from owner" }, { status: 400 });
  }

  await db
    .update(businessMembers)
    .set({ role })
    .where(and(eq(businessMembers.id, memberId), eq(businessMembers.businessId, id)));

  revalidatePath("/settings/org");
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; memberId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { id, memberId } = await params;

  // Check if user owns the business
  const [business] = await db
    .select()
    .from(businesses)
    .where(and(eq(businesses.id, id), eq(businesses.userId, dbUser.id)))
    .limit(1);

  if (!business) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }

  // Check if member exists
  const [member] = await db
    .select()
    .from(businessMembers)
    .where(and(eq(businessMembers.id, memberId), eq(businessMembers.businessId, id)))
    .limit(1);

  if (!member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  // Prevent removing yourself as owner
  if (member.userId === dbUser.id) {
    return NextResponse.json({ error: "Cannot remove yourself as owner" }, { status: 400 });
  }

  await db
    .delete(businessMembers)
    .where(and(eq(businessMembers.id, memberId), eq(businessMembers.businessId, id)));

  revalidatePath("/settings/org");
  return NextResponse.json({ ok: true });
}