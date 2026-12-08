import { z } from "zod";
import { and, eq, inArray, lte } from "drizzle-orm";
import { db, leadRuns, leadSchedules } from "@/db";
import { verifyJobSignature } from "@/lib/jobs/runner";
import { runScheduledSearch } from "@/lib/jobs/scheduler";
import { expireStaleLeadRuns } from "@/lib/plans";

export const runtime = "nodejs";
export const maxDuration = 300;

const schedulePayloadSchema = z.union([
  z.object({ scheduleId: z.uuid() }),
  z.object({ sweep: z.literal(true) }),
]);

export async function POST(request: Request) {
  const body = await request.text();
  if (!verifyJobSignature(body, request.headers.get("x-velosig-signature"))) {
    return Response.json({ error: "Invalid signature." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return Response.json({ error: "Invalid schedule payload." }, { status: 400 });
  }
  const parsed = schedulePayloadSchema.safeParse(payload);
  if (!parsed.success) return Response.json({ error: "Invalid schedule payload." }, { status: 400 });

  const deliveryId = request.headers.get("x-velosig-run-id");
  const validDeliveryId = deliveryId && deliveryId.length <= 128 ? deliveryId : null;

  if ("scheduleId" in parsed.data) {
    const result = await runScheduledSearch(parsed.data.scheduleId, {
      source: "cloud",
      deliveryId: validDeliveryId,
    });
    return Response.json({ status: result.status });
  }

  // Cron sweep triggered by Appwrite scheduled_sweep: expire stale runs & trigger due schedules.
  await expireStaleLeadRuns(inArray(leadRuns.status, ["queued", "running"])).catch((err) =>
    console.error("[scheduled-run] expireStaleLeadRuns failed:", err)
  );

  const now = new Date();
  const due = await db
    .select({ id: leadSchedules.id })
    .from(leadSchedules)
    .where(and(eq(leadSchedules.enabled, true), lte(leadSchedules.nextRunAt, now)))
    .limit(50);

  const results = await Promise.allSettled(
    due.map((s) =>
      runScheduledSearch(s.id, {
        source: "cloud",
        deliveryId: validDeliveryId ? `${validDeliveryId}:${s.id}` : null,
      })
    )
  );

  return Response.json({
    swept: due.length,
    started: results.filter((r) => r.status === "fulfilled" && r.value.status === "started").length,
  });
}
