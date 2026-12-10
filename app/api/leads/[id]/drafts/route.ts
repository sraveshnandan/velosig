import { and, eq } from "drizzle-orm";
import { businesses, db, leads } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { generateLeadDrafts } from "@/lib/ai/lead-drafts";
import { getUserAiTarget } from "@/lib/ai/user-providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Writes the outreach drafts for one saved lead (used when a run saved leads before drafting). */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });

  const { id } = await params;
  const [row] = await db
    .select({ lead: leads, business: businesses })
    .from(leads)
    .innerJoin(businesses, eq(businesses.id, leads.businessId))
    .where(and(eq(leads.id, id), eq(businesses.userId, user.id)))
    .limit(1);

  if (!row) return Response.json({ error: "Lead not found." }, { status: 404 });
  if (row.lead.drafts?.replyComment) return Response.json({ drafts: row.lead.drafts });

  try {
    const target = await getUserAiTarget(user.id);
    const drafts = await generateLeadDrafts(row.business, row.lead, { target });
    await db.update(leads).set({ drafts }).where(eq(leads.id, id));
    return Response.json({ drafts });
  } catch (err) {
    console.error("[leads] draft generation failed:", (err as Error).message);
    return Response.json({ error: "Couldn't write a draft right now — try again in a moment." }, { status: 502 });
  }
}
