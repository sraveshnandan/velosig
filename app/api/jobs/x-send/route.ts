import { runOutreachSend } from "@/lib/outreach/run-send";
import { uuidRe } from "@/lib/leads";
import { verifyCloudhikeSignature } from "@/lib/jobs/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Called by CloudHike Jobs (production) to send one approved direct message. Delivery is
 * at-least-once, so runOutreachSend only claims a "queued" item.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyCloudhikeSignature(raw, request.headers.get("x-cloudhike-signature"))) {
    return Response.json({ error: "bad signature" }, { status: 401 });
  }

  let itemId: unknown;
  try {
    itemId = (JSON.parse(raw) as { itemId?: unknown }).itemId;
  } catch {}
  if (typeof itemId !== "string" || !uuidRe.test(itemId)) return Response.json({ error: "itemId required" }, { status: 400 });

  const result = await runOutreachSend(itemId);
  return Response.json(result);
}
