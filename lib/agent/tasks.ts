import "server-only";

import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { agentTaskSteps, agentTasks, db, type AgentTask } from "@/db";

export async function createTask(input: { userId: number; businessId?: string | null; title: string; instruction: string; mode?: string }): Promise<AgentTask> {
  const [row] = await db
    .insert(agentTasks)
    .values({
      userId: input.userId,
      businessId: input.businessId ?? null,
      title: input.title.trim().slice(0, 120),
      instruction: input.instruction.trim().slice(0, 4_000),
      mode: input.mode === "approve" ? "approve" : "autopilot",
    })
    .returning();
  return row;
}

export async function getTask(userId: number, id: string): Promise<AgentTask | null> {
  const [row] = await db.select().from(agentTasks).where(and(eq(agentTasks.id, id), eq(agentTasks.userId, userId))).limit(1);
  return row ?? null;
}

export async function getTaskById(id: string): Promise<AgentTask | null> {
  const [row] = await db.select().from(agentTasks).where(eq(agentTasks.id, id)).limit(1);
  return row ?? null;
}

export async function listTasks(userId: number, limit = 50): Promise<AgentTask[]> {
  return db.select().from(agentTasks).where(eq(agentTasks.userId, userId)).orderBy(desc(agentTasks.createdAt)).limit(limit);
}

export async function listSteps(taskId: string, limit = 300) {
  return db.select().from(agentTaskSteps).where(eq(agentTaskSteps.taskId, taskId)).orderBy(agentTaskSteps.idx).limit(limit);
}

export async function claimTask(taskId: string): Promise<AgentTask | null> {
  const [row] = await db
    .update(agentTasks)
    .set({ status: "running", startedAt: new Date(), needsHuman: false, humanReason: null })
    .where(and(eq(agentTasks.id, taskId), eq(agentTasks.status, "queued")))
    .returning();
  return row ?? null;
}

export async function addStep(taskId: string, idx: number, kind: string, name: string | null, detail: string | null, data?: unknown): Promise<void> {
  await db.insert(agentTaskSteps).values({ taskId, idx, kind, name, detail: detail?.slice(0, 2_000) ?? null, data: data ?? null }).catch(() => {});
}

export async function updateTask(
  taskId: string,
  patch: Partial<Pick<AgentTask, "progress" | "turns" | "result" | "error" | "needsHuman" | "humanReason" | "status" | "jobRunId">>
): Promise<void> {
  await db.update(agentTasks).set(patch).where(eq(agentTasks.id, taskId));
}

export async function finishTask(
  taskId: string,
  status: "succeeded" | "failed" | "waiting_human" | "cancelled",
  opts: { result?: string | null; error?: string | null; humanReason?: string | null } = {}
): Promise<void> {
  await db
    .update(agentTasks)
    .set({
      status,
      result: opts.result ?? null,
      error: opts.error ?? null,
      needsHuman: status === "waiting_human",
      humanReason: opts.humanReason ?? null,
      finishedAt: status === "waiting_human" ? null : new Date(),
    })
    .where(eq(agentTasks.id, taskId));
}

export async function countActiveTasks(userId: number): Promise<number> {
  const rows = await db
    .select({ id: agentTasks.id })
    .from(agentTasks)
    .where(and(eq(agentTasks.userId, userId), inArray(agentTasks.status, ["queued", "running", "waiting_human"])));
  return rows.length;
}

export async function cancelTask(userId: number, id: string): Promise<boolean> {
  const [row] = await db
    .update(agentTasks)
    .set({ status: "cancelled", finishedAt: new Date() })
    .where(and(eq(agentTasks.id, id), eq(agentTasks.userId, userId), inArray(agentTasks.status, ["queued", "running", "waiting_human"])))
    .returning({ id: agentTasks.id });
  return !!row;
}

/** Marks long-running tasks as failed (a lost worker should not leave a task "running" forever). */
export async function expireStaleTasks(): Promise<void> {
  const cutoff = new Date(Date.now() - 15 * 60_000);
  await db
    .update(agentTasks)
    .set({ status: "failed", error: "The task timed out.", finishedAt: new Date() })
    .where(and(eq(agentTasks.status, "running"), lt(agentTasks.createdAt, cutoff)));
}
