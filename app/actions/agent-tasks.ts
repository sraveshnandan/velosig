"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDbUser } from "@/lib/businesses";
import { cancelTask, createTask, getTask, listSteps, listTasks } from "@/lib/agent/tasks";
import { dispatchAgentTask } from "@/lib/agent/dispatch";
import type { AgentTask } from "@/db";

export type TaskDto = {
  id: string;
  title: string;
  instruction: string;
  status: string;
  mode: string;
  progress: number;
  turns: number;
  stepBudget: number;
  result: string | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
};

function toDto(t: AgentTask): TaskDto {
  return {
    id: t.id,
    title: t.title,
    instruction: t.instruction,
    status: t.status,
    mode: t.mode,
    progress: t.progress,
    turns: t.turns,
    stepBudget: t.stepBudget,
    result: t.result,
    error: t.error,
    createdAt: t.createdAt.toISOString(),
    finishedAt: t.finishedAt ? t.finishedAt.toISOString() : null,
  };
}

export async function listAgentTasksAction(): Promise<{ tasks: TaskDto[] }> {
  const user = await getDbUser();
  if (!user) return { tasks: [] };
  const rows = await listTasks(user.id);
  return { tasks: rows.map(toDto) };
}

export async function getAgentTaskAction(id: string): Promise<{ task: TaskDto | null; steps: { idx: number; kind: string; name: string | null; detail: string | null }[] }> {
  const user = await getDbUser();
  if (!user) return { task: null, steps: [] };
  const task = await getTask(user.id, id);
  if (!task) return { task: null, steps: [] };
  const steps = await listSteps(task.id);
  return { task: toDto(task), steps: steps.map((s) => ({ idx: s.idx, kind: s.kind, name: s.name, detail: s.detail })) };
}

const createSchema = z.object({
  title: z.string().trim().min(1).max(120),
  instruction: z.string().trim().min(1).max(4_000),
  businessId: z.string().uuid().optional(),
  mode: z.enum(["autopilot", "approve"]).optional(),
});

export async function createAgentTaskAction(input: z.infer<typeof createSchema>): Promise<{ success: boolean; taskId?: string; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid task." };
  const task = await createTask({ userId: user.id, businessId: parsed.data.businessId ?? null, title: parsed.data.title, instruction: parsed.data.instruction, mode: parsed.data.mode });
  await dispatchAgentTask(task.id);
  revalidatePath("/tasks");
  return { success: true, taskId: task.id };
}

export async function cancelAgentTaskAction(id: string): Promise<{ success: boolean }> {
  const user = await getDbUser();
  if (!user) return { success: false };
  const ok = await cancelTask(user.id, id);
  revalidatePath("/tasks");
  return { success: ok };
}
