import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { db, businesses, type SocialLinks } from "@/db";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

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

  const { x, linkedin, instagram } = body;
  const socialLinks: SocialLinks = { x: null, linkedin: null, instagram: null };

  if (typeof x === "string" && x.trim()) socialLinks.x = x.trim();
  if (typeof linkedin === "string" && linkedin.trim()) socialLinks.linkedin = linkedin.trim();
  if (typeof instagram === "string" && instagram.trim()) socialLinks.instagram = instagram.trim();

  await db
    .update(businesses)
    .set({ socialLinks })
    .where(and(eq(businesses.id, id), eq(businesses.userId, dbUser.id)));

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}