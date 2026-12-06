import { runAgentTask } from "@/lib/agent/run-task";
import { uuidRe } from "@/lib/leads";
import { verifyCloudhikeSignature } from "@/lib/jobs/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Called by CloudHike Jobs (production) to run one background task. Delivery is at-least-once, so
 * runAgentTask only claims a "queued" task.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyCloudhikeSignature(raw, request.headers.get("x-cloudhike-signature"))) {
    return Response.json({ error: "bad signature" }, { status: 401 });
  }

  let taskId: unknown;
  try {
    taskId = (JSON.parse(raw) as { taskId?: unknown }).taskId;
  } catch {}
  if (typeof taskId !== "string" || !uuidRe.test(taskId)) return Response.json({ error: "taskId required" }, { status: 400 });

  const result = await runAgentTask(taskId);
  return Response.json(result);
}
