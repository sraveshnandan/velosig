import { and, eq } from "drizzle-orm";
import { db, businesses, leads } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { verifyEmail } from "@/lib/email-verify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const [row] = await db
    .select({ lead: leads })
    .from(leads)
    .innerJoin(businesses, eq(businesses.id, leads.businessId))
    .where(and(eq(leads.id, id), eq(businesses.userId, user.id)))
    .limit(1);

  if (!row) return Response.json({ error: "Lead not found" }, { status: 404 });
  if (!row.lead.email) return Response.json({ error: "Lead has no email to verify" }, { status: 400 });

  const result = await verifyEmail(row.lead.email);

  await db
    .update(leads)
    .set({ emailConfidence: result.confidence })
    .where(eq(leads.id, id));

  return Response.json({ ok: true, ...result });
}
