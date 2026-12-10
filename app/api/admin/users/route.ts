import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, users, businesses, leadRuns, proRequests } from "@/db";
import { isAdminEmail } from "@/lib/admin";
import { getDbUser } from "@/lib/businesses";
import { setUserPlan } from "@/lib/jobs/scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function verifyAdmin() {
  const user = await getDbUser();
  if (!user) return { error: "Unauthorized", status: 401 };
  if (!isAdminEmail(user.email)) return { error: "Forbidden", status: 403 };
  return { user };
}

const userListSchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(50),
  search: z.string().optional(),
  plan: z.enum(["free", "pro", "all"]).default("all"),
  sort: z.enum(["createdAt", "lastSignInAt", "email", "name"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export async function GET(request: Request) {
  const auth = await verifyAdmin();
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const parsed = userListSchema.safeParse(Object.fromEntries(searchParams));
  if (!parsed.success) return Response.json({ error: "Invalid query" }, { status: 400 });

  const { page, limit, search, plan, sort, order } = parsed.data;

  try {
    const allUsers = await db
      .select()
      .from(users)
      .where(plan !== "all" ? eq(users.plan, plan) : undefined)
      .orderBy(desc(users.createdAt))
      .limit(250);

    const needle = search?.trim().toLowerCase();
    const filtered = needle
      ? allUsers.filter(
          (u) =>
            u.email.toLowerCase().includes(needle) ||
            (u.name?.toLowerCase().includes(needle) ?? false)
        )
      : allUsers;

    filtered.sort((a, b) => {
      const mul = order === "asc" ? 1 : -1;
      if (sort === "email") return a.email.localeCompare(b.email) * mul;
      if (sort === "name") return (a.name || "").localeCompare(b.name || "") * mul;
      const aTime = new Date(sort === "lastSignInAt" ? a.lastSignInAt : a.createdAt).getTime();
      const bTime = new Date(sort === "lastSignInAt" ? b.lastSignInAt : b.createdAt).getTime();
      return (aTime - bTime) * mul;
    });

    const total = filtered.length;
    const offset = (page - 1) * limit;
    const rows = filtered.slice(offset, offset + limit);
    const userIds = rows.map((r) => r.id);

    const bizCountMap = new Map<number, number>();
    const runCountMap = new Map<number, number>();
    const reqMap = new Map<number, { status: string; createdAt: Date }>();

    if (userIds.length > 0) {
      const [bizRows, runRows, reqRows] = await Promise.all([
        db.select({ userId: businesses.userId }).from(businesses).where(inArray(businesses.userId, userIds)),
        db.select({ userId: leadRuns.userId }).from(leadRuns).where(inArray(leadRuns.userId, userIds)),
        db.select({ userId: proRequests.userId, status: proRequests.status, createdAt: proRequests.createdAt })
          .from(proRequests)
          .where(inArray(proRequests.userId, userIds))
          .orderBy(desc(proRequests.createdAt)),
      ]);

      for (const b of bizRows) {
        if (b.userId != null) bizCountMap.set(b.userId, (bizCountMap.get(b.userId) ?? 0) + 1);
      }
      for (const r of runRows) {
        if (r.userId != null) runCountMap.set(r.userId, (runCountMap.get(r.userId) ?? 0) + 1);
      }
      for (const rq of reqRows) {
        if (!reqMap.has(rq.userId)) reqMap.set(rq.userId, { status: rq.status, createdAt: rq.createdAt });
      }
    }

    return Response.json({
      users: rows.map((u) => ({
        ...u,
        businessesCount: bizCountMap.get(u.id) ?? 0,
        runsCount: runCountMap.get(u.id) ?? 0,
        latestProRequest: reqMap.get(u.id) ?? null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("[admin/users] Error fetching users:", err);
    return Response.json({ error: "Failed to fetch users" }, { status: 500 });
  }
}

const updatePlanSchema = z.object({
  userId: z.number().int().positive(),
  plan: z.enum(["free", "pro"]),
});

export async function PATCH(request: Request) {
  const auth = await verifyAdmin();
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = updatePlanSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  try {
    await setUserPlan(parsed.data.userId, parsed.data.plan);
    return Response.json({ success: true, userId: parsed.data.userId, plan: parsed.data.plan });
  } catch (err) {
    console.error("[admin/users] Error updating plan:", err);
    return Response.json({ error: "Failed to update user plan" }, { status: 500 });
  }
}

const deleteUserSchema = z.object({
  userId: z.number().int().positive(),
});

export async function DELETE(request: Request) {
  const auth = await verifyAdmin();
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = deleteUserSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  if (parsed.data.userId === auth.user!.id) {
    return Response.json({ error: "Cannot delete your own admin account" }, { status: 400 });
  }

  try {
    await db.delete(users).where(eq(users.id, parsed.data.userId));
    return Response.json({ success: true });
  } catch (err) {
    console.error("[admin/users] Error deleting user:", err);
    return Response.json({ error: "Failed to delete user" }, { status: 500 });
  }
}
