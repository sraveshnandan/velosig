import { and, eq } from "drizzle-orm";
import { agentTasks, db } from "@/db";
import { getDbUser } from "@/lib/businesses";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const [task] = await db
    .select({
      id: agentTasks.id,
      title: agentTasks.title,
      status: agentTasks.status,
      mode: agentTasks.mode,
      progress: agentTasks.progress,
      result: agentTasks.result,
      error: agentTasks.error,
    })
    .from(agentTasks)
    .where(and(eq(agentTasks.id, id), eq(agentTasks.userId, user.id)))
    .limit(1);

  if (!task) return Response.json({ error: "Task not found" }, { status: 404 });
  return Response.json({ task });
}
