import { getDbUser } from "@/lib/businesses";
import { db, alertSettings } from "@/db";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z.object({
  webhookUrl: z.string().url().nullable().optional(),
  webhookType: z.enum(["slack", "discord", "generic"]).optional(),
  minScore: z.number().int().min(0).max(100).optional(),
  notifyOnEmailFound: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

export async function GET() {
  await cookies();
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const [row] = await db.select().from(alertSettings).where(eq(alertSettings.userId, user.id)).limit(1);
  return Response.json({ settings: row ?? null });
}

export async function PATCH(request: Request) {
  await cookies();
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid payload" }, { status: 400 });

  const [existing] = await db.select().from(alertSettings).where(eq(alertSettings.userId, user.id)).limit(1);

  if (existing) {
    const [updated] = await db
      .update(alertSettings)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(alertSettings.userId, user.id))
      .returning();
    return Response.json({ settings: updated });
  }

  const [created] = await db
    .insert(alertSettings)
    .values({ userId: user.id, ...parsed.data })
    .returning();
  return Response.json({ settings: created });
}

export async function POST() {
  await cookies();
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const [row] = await db.select().from(alertSettings).where(eq(alertSettings.userId, user.id)).limit(1);
  if (!row?.webhookUrl) return Response.json({ error: "No webhook configured" }, { status: 400 });

  const { dispatchAlert } = await import("@/lib/alerts/dispatcher");
  await dispatchAlert(row.webhookUrl, row.webhookType, {
    platform: "reddit",
    personName: "Test Lead",
    username: "u/test_user",
    score: 90,
    postUrl: "https://reddit.com/r/test/comments/123",
    email: "test@example.com",
  });

  return Response.json({ ok: true });
}
