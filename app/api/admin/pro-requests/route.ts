import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, proRequests, users } from "@/db";
import { isAdminEmail } from "@/lib/admin";
import { getDbUser } from "@/lib/businesses";
import { grantProTrial } from "@/lib/plans";
import { setUserPlan } from "@/lib/jobs/scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const decisionSchema = z.object({
  requestId: z.string().uuid(),
  action: z.enum(["approve", "reject", "revoke"]),
  adminNote: z.string().trim().max(500).optional().default(""),
});

export async function GET() {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdminEmail(user.email)) return Response.json({ error: "Forbidden" }, { status: 403 });

  const rows = await db.select().from(proRequests).orderBy(desc(proRequests.createdAt)).limit(200);
  return Response.json({ requests: rows });
}

export async function POST(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdminEmail(user.email)) return Response.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid decision payload." }, { status: 400 });
  }

  const [target] = await db
    .select()
    .from(proRequests)
    .where(eq(proRequests.id, parsed.data.requestId))
    .limit(1);

  if (!target) return Response.json({ error: "Request not found." }, { status: 404 });

  if (parsed.data.action === "approve") {
    await grantProTrial(target.userId, user.id);
  } else if (parsed.data.action === "revoke") {
    await setUserPlan(target.userId, "free");
    await db.update(users).set({ planTrialUntil: null, trialGrantedBy: null }).where(eq(users.id, target.userId));
  }

  const nextStatus = parsed.data.action === "approve" ? "approved" : "rejected";
  const [updated] = await db
    .update(proRequests)
    .set({
      status: nextStatus,
      adminNote: parsed.data.adminNote || null,
      reviewedAt: new Date(),
    })
    .where(eq(proRequests.id, target.id))
    .returning();

  return Response.json({ request: updated });
}
