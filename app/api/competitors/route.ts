import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, businesses, type CompetitorMonitor } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { canUseFeature } from "@/lib/feature-flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_HOSTS: Record<CompetitorMonitor["platform"], string[]> = {
  linkedin: ["linkedin.com", "www.linkedin.com"],
  x: ["x.com", "www.x.com", "twitter.com", "www.twitter.com"],
  reddit: ["reddit.com", "www.reddit.com", "old.reddit.com"],
};

function isValidMonitorUrl(rawUrl: string, platform: CompetitorMonitor["platform"]): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_HOSTS[platform].includes(host)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const createSchema = z.object({
  businessId: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
  platform: z.enum(["linkedin", "x", "reddit"]),
  url: z.string().trim().min(5).max(500),
});

const toggleSchema = z.object({
  businessId: z.string().uuid(),
  id: z.string().min(1),
  enabled: z.boolean(),
});

const deleteSchema = z.object({
  businessId: z.string().uuid(),
  id: z.string().min(1),
});

function proRequired() {
  return Response.json(
    {
      error: "Competitor engager tracking is a Pro feature. Upgrade to unlock it.",
      code: "PRO_REQUIRED",
    },
    { status: 403 }
  );
}

export async function POST(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUseFeature(user, "competitorTracking")) return proRequired();

  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid competitor monitor details." }, { status: 400 });

  const normalizedUrl = isValidMonitorUrl(parsed.data.url, parsed.data.platform);
  if (!normalizedUrl) {
    return Response.json(
      { error: `Enter a valid ${parsed.data.platform} URL (e.g. https://${ALLOWED_HOSTS[parsed.data.platform][0]}/...).` },
      { status: 400 }
    );
  }

  const [biz] = await db
    .select({ id: businesses.id, competitorMonitors: businesses.competitorMonitors })
    .from(businesses)
    .where(and(eq(businesses.id, parsed.data.businessId), eq(businesses.userId, user.id)))
    .limit(1);

  if (!biz) return Response.json({ error: "Business not found" }, { status: 404 });

  const current = Array.isArray(biz.competitorMonitors) ? biz.competitorMonitors : [];
  if (current.length >= 20) {
    return Response.json({ error: "Maximum of 20 competitor monitors per business." }, { status: 400 });
  }

  const monitor: CompetitorMonitor = {
    id: randomUUID(),
    name: parsed.data.name,
    platform: parsed.data.platform,
    url: normalizedUrl,
    enabled: true,
  };

  const next = [...current, monitor];
  await db.update(businesses).set({ competitorMonitors: next }).where(eq(businesses.id, biz.id));
  return Response.json({ monitors: next, monitor });
}

export async function PATCH(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUseFeature(user, "competitorTracking")) return proRequired();

  const body = await request.json().catch(() => null);
  const parsed = toggleSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  const [biz] = await db
    .select({ id: businesses.id, competitorMonitors: businesses.competitorMonitors })
    .from(businesses)
    .where(and(eq(businesses.id, parsed.data.businessId), eq(businesses.userId, user.id)))
    .limit(1);

  if (!biz) return Response.json({ error: "Business not found" }, { status: 404 });

  const current = Array.isArray(biz.competitorMonitors) ? biz.competitorMonitors : [];
  const next = current.map((m) => (m.id === parsed.data.id ? { ...m, enabled: parsed.data.enabled } : m));
  await db.update(businesses).set({ competitorMonitors: next }).where(eq(businesses.id, biz.id));
  return Response.json({ monitors: next });
}

export async function DELETE(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUseFeature(user, "competitorTracking")) return proRequired();

  const body = await request.json().catch(() => null);
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  const [biz] = await db
    .select({ id: businesses.id, competitorMonitors: businesses.competitorMonitors })
    .from(businesses)
    .where(and(eq(businesses.id, parsed.data.businessId), eq(businesses.userId, user.id)))
    .limit(1);

  if (!biz) return Response.json({ error: "Business not found" }, { status: 404 });

  const current = Array.isArray(biz.competitorMonitors) ? biz.competitorMonitors : [];
  const next = current.filter((m) => m.id !== parsed.data.id);
  await db.update(businesses).set({ competitorMonitors: next }).where(eq(businesses.id, biz.id));
  return Response.json({ monitors: next });
}
