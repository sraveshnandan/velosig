import "server-only";

import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { eq } from "drizzle-orm";
import { businesses, db } from "@/db";
import { gemini, geminiConfig } from "@/lib/ai/gemini";
import { ASSISTANT_TOOLS, runAssistantTool } from "@/lib/ai/assistant/tools";
import { PROPOSAL_ACTIONS, isProposalTool, performAssistantAction } from "@/lib/ai/assistant/perform";
import { notifyOwnerText } from "@/lib/ai/assistant/notify";
import { addStep, claimTask, finishTask, updateTask } from "@/lib/agent/tasks";
import type { UiBlock } from "@/lib/ai/assistant/types";

// The background agent may not spawn more tasks (no recursion) and may never send X DMs itself.
const TASK_TOOLS = ASSISTANT_TOOLS.filter((t) => !["start_background_task", "approve_x_outreach"].includes(t.function.name));

function systemPrompt(businessName: string | null) {
  return [
    "You are Velosig's autonomous background agent. Complete the user's task end-to-end using the tools.",
    businessName ? `Business in focus: ${businessName}.` : "The task may span all of the user's businesses.",
    "",
    "Rules:",
    "- You are on FULL AUTOPILOT for our own platform: you may send outreach emails, update records, create rules/schedules, and forward notifications without asking.",
    "- HARD LIMIT: never post, comment, follow, or like on any social platform (X, LinkedIn, Reddit, Instagram, Facebook). X DMs may only be drafted with draft_x_outreach for human approval; never send one yourself. If a task needs anything else social, stop and report it.",
    "- Work efficiently: batch reads, act on many leads where sensible, and avoid repeating a tool call that already succeeded.",
    "- Only claim an action succeeded if its tool returned success.",
    "- When done, reply with a short plain-text summary of what you did (no Markdown tables).",
  ].join("\n");
}

/**
 * Runs one background task to completion (or failure). Safe to call more than once: only a
 * "queued" task is claimed.
 */
export async function runAgentTask(taskId: string): Promise<{ status: string }> {
  const task = await claimTask(taskId);
  if (!task) return { status: "skipped" };
  const userId = task.userId;

  try {
    const [biz] = task.businessId
      ? await db.select({ id: businesses.id, name: businesses.name }).from(businesses).where(eq(businesses.id, task.businessId)).limit(1)
      : [];
    const messages: ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt(biz?.name ?? null) },
      { role: "user", content: task.instruction },
    ];
    const { model, temperature } = geminiConfig();
    const budget = Math.max(1, task.stepBudget);
    let step = 0;
    let summary = "";

    for (; step < budget; step++) {
      const res = await gemini().chat.completions.create({
        model,
        messages,
        tools: TASK_TOOLS,
        tool_choice: "auto",
        temperature,
        max_tokens: 2_000,
        reasoning_effort: "low",
      });
      const msg = res.choices[0]?.message;
      if (!msg) throw new Error("The model returned no response.");

      const calls = (msg.tool_calls ?? []).filter((c) => c.type === "function");
      if (!calls.length) {
        summary = (msg.content ?? "").trim();
        await addStep(taskId, step, "result", null, summary);
        break;
      }

      messages.push(msg as ChatCompletionMessageParam);
      if (msg.content?.trim()) await addStep(taskId, step, "thought", null, msg.content.trim());

      const outcomes = await Promise.all(
        calls.map(async (call) => {
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(call.function.arguments || "{}");
          } catch {
            // ignore malformed args
          }
          // Autopilot: execute proposed actions directly (email/forward/follow-ups).
          if (task.mode === "autopilot" && isProposalTool(call.function.name)) {
            const out = await performAssistantAction(userId, PROPOSAL_ACTIONS[call.function.name], args);
            return { call, result: out as unknown, blocks: [] as UiBlock[] };
          }
          const out = await runAssistantTool({ userId }, call.function.name, args as never);
          return { call, result: out.result, blocks: out.blocks };
        })
      );

      for (const o of outcomes) {
        await addStep(taskId, step, "tool", o.call.function.name, summarizeResult(o.result), { args: o.call.function.arguments?.slice(0, 500) });
        messages.push({ role: "tool", tool_call_id: o.call.id, content: JSON.stringify(o.result).slice(0, 4_000) });
      }
      await updateTask(taskId, { turns: step + 1, progress: Math.round(((step + 1) / budget) * 100) });
    }

    if (!summary) summary = "Task finished.";
    await finishTask(taskId, "succeeded", { result: summary.slice(0, 4_000) });
    await notifyOwnerText(userId, `✅ Task done: ${task.title}\n\n${summary.slice(0, 400)}`);
    return { status: "succeeded" };
  } catch (err) {
    const message = (err as Error).message || "The task failed.";
    await addStep(taskId, task.turns + 1, "error", null, message.slice(0, 1_000));
    await finishTask(taskId, "failed", { error: message.slice(0, 1_000) });
    await notifyOwnerText(userId, `⚠️ Task failed: ${task.title}\n\n${message.slice(0, 300)}`);
    return { status: "failed" };
  }
}

function summarizeResult(result: unknown): string {
  if (result && typeof result === "object") {
    const r = result as { error?: unknown; message?: unknown; ok?: unknown };
    if (r.error) return String(r.error).slice(0, 500);
    if (r.message) return String(r.message).slice(0, 500);
  }
  try {
    return JSON.stringify(result).slice(0, 500);
  } catch {
    return String(result).slice(0, 500);
  }
}
