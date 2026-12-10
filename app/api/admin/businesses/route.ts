import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, businesses, users, leadRuns, leads } from "@/db";
import { isAdminEmail } from "@/lib/admin";
import { getDbUser } from "@/lib/businesses";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function verifyAdmin() {
  const user = await getDbUser();
  if (!user) return { error: "Unauthorized", status: 401 };
  if (!isAdminEmail(user.email)) return { error: "Forbidden", status: 403 };
  return { user };
}

const businessListSchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(50),
  search: z.string().optional(),
  status: z.enum(["ready", "pending", "scanning", "failed", "all"]).default("all"),
  sort: z.enum(["createdAt", "updatedAt", "name", "website"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export async function GET(request: Request) {
  const auth = await verifyAdmin();
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const parsed = businessListSchema.safeParse(Object.fromEntries(searchParams));
  if (!parsed.success) return Response.json({ error: "Invalid query" }, { status: 400 });

  const { page, limit, search, status, sort, order } = parsed.data;

  try {
    const allBusinesses = await db
      .select()
      .from(businesses)
      .where(status !== "all" ? eq(businesses.status, status) : undefined)
      .orderBy(desc(businesses.createdAt))
      .limit(250);

    const needle = search?.trim().toLowerCase();
    const filtered = needle
      ? allBusinesses.filter(
          (b) =>
            b.name.toLowerCase().includes(needle) ||
            b.website.toLowerCase().includes(needle)
        )
      : allBusinesses;

    filtered.sort((a, b) => {
      const mul = order === "asc" ? 1 : -1;
      if (sort === "name") return a.name.localeCompare(b.name) * mul;
      if (sort === "website") return a.website.localeCompare(b.website) * mul;
      const aTime = new Date(sort === "updatedAt" ? a.updatedAt : a.createdAt).getTime();
      const bTime = new Date(sort === "updatedAt" ? b.updatedAt : b.createdAt).getTime();
      return (aTime - bTime) * mul;
    });

    const total = filtered.length;
    const offset = (page - 1) * limit;
    const rows = filtered.slice(offset, offset + limit);

    const businessIds = rows.map((r) => r.id);
    const ownerIds = [...new Set(rows.map((r) => r.userId).filter((id): id is number => id != null))];

    const ownerMap = new Map<number, { email: string; name: string | null }>();
    const runCountMap = new Map<string, number>();
    const leadCountMap = new Map<string, number>();
    const latestRunMap = new Map<string, { id: string; status: string; createdAt: Date; leadsFound: number }>();

    if (ownerIds.length > 0) {
      const owners = await db
        .select({ id: users.id, email: users.email, name: users.name })
        .from(users)
        .where(inArray(users.id, ownerIds));
      for (const o of owners) ownerMap.set(o.id, { email: o.email, name: o.name });
    }

    if (businessIds.length > 0) {
      const [runRows, leadRows] = await Promise.all([
        db.select({ id: leadRuns.id, businessId: leadRuns.businessId, status: leadRuns.status, createdAt: leadRuns.createdAt, leadsFound: leadRuns.leadsFound })
          .from(leadRuns)
          .where(inArray(leadRuns.businessId, businessIds))
          .orderBy(desc(leadRuns.createdAt)),
        db.select({ businessId: leads.businessId })
          .from(leads)
          .where(inArray(leads.businessId, businessIds)),
      ]);

      for (const r of runRows) {
        runCountMap.set(r.businessId, (runCountMap.get(r.businessId) ?? 0) + 1);
        if (!latestRunMap.has(r.businessId)) {
          latestRunMap.set(r.businessId, { id: r.id, status: r.status, createdAt: r.createdAt, leadsFound: r.leadsFound });
        }
      }
      for (const l of leadRows) {
        leadCountMap.set(l.businessId, (leadCountMap.get(l.businessId) ?? 0) + 1);
      }
    }

    return Response.json({
      businesses: rows.map((b) => ({
        ...b,
        owner: b.userId != null ? (ownerMap.get(b.userId) ?? null) : null,
        runsCount: runCountMap.get(b.id) ?? 0,
        leadsCount: leadCountMap.get(b.id) ?? 0,
        latestRun: latestRunMap.get(b.id) ?? null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("[admin/businesses] Error fetching businesses:", err);
    return Response.json({ error: "Failed to fetch businesses" }, { status: 500 });
  }
}

const deleteBizSchema = z.object({ businessId: z.string().uuid() });

export async function DELETE(request: Request) {
  const auth = await verifyAdmin();
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = deleteBizSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  try {
    await db.delete(businesses).where(eq(businesses.id, parsed.data.businessId));
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[admin/businesses] Error deleting business:", err);
    return Response.json({ error: "Failed to delete business" }, { status: 500 });
  }
}
