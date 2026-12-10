import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, proRequests } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { getPlan } from "@/lib/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  companyName: z.string().trim().min(1, "Company or project name is required.").max(120),
  companyWebsite: z.string().trim().max(300).optional().default(""),
  role: z.string().trim().min(1, "Your role is required.").max(80),
  teamSize: z.enum(["Solo", "2-10", "11-50", "50+"]),
  useCase: z.string().trim().min(10, "Please describe your use case (at least 10 characters).").max(1500),
});

export async function GET() {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const [latest] = await db
    .select()
    .from(proRequests)
    .where(eq(proRequests.userId, user.id))
    .orderBy(desc(proRequests.createdAt))
    .limit(1);

  return Response.json({ request: latest ?? null });
}

export async function POST(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  if (getPlan(user) === "pro") {
    return Response.json({ error: "Your account is already on the Pro plan." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Check your request details." }, { status: 400 });
  }

  const [existing] = await db
    .select({ id: proRequests.id, status: proRequests.status })
    .from(proRequests)
    .where(eq(proRequests.userId, user.id))
    .orderBy(desc(proRequests.createdAt))
    .limit(1);

  if (existing?.status === "pending") {
    return Response.json({ error: "You already have a pending Pro access request under review." }, { status: 409 });
  }

  const [created] = await db
    .insert(proRequests)
    .values({
      id: randomUUID(),
      userId: user.id,
      userEmail: user.email,
      userName: user.name ?? null,
      companyName: parsed.data.companyName,
      companyWebsite: parsed.data.companyWebsite || null,
      role: parsed.data.role,
      teamSize: parsed.data.teamSize,
      useCase: parsed.data.useCase,
      status: "pending",
    })
    .returning();

  return Response.json({ request: created }, { status: 201 });
}
