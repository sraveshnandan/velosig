import "server-only";

import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { eq } from "drizzle-orm";
import { businesses, db } from "@/db";
import { gemini, geminiConfig } from "@/lib/ai/gemini";
import { ASSISTANT_TOOLS, runAssistantTool } from "@/lib/ai/assistant/tools";
import type { UiBlock } from "@/lib/ai/assistant/types";

const MAX_TURNS = 8;

export type AssistantHistoryItem = { role: "user" | "assistant"; content: string };

export type AssistantTurnResult = { text: string; blocks: UiBlock[] };

// `extra` carries the provider's opaque per-call metadata. For Gemini 3 the OpenAI-compat endpoint
// returns `extra_content.google.thought_signature`, which MUST be echoed back in the next turn's
// functionCall part or the API rejects the request with a 400 (INVALID_ARGUMENT).
type ToolCallAcc = { id: string; name: string; args: string; extra?: unknown };
type TurnResult = { content: string; calls: ToolCallAcc[] };

/**
 * Runs one assistant turn: a bounded tool-calling loop over Gemini, with the model's text streamed
 * back through `onText` as it is generated. Read tools run immediately; mutating tools are limited
 * to status updates and *proposed* forwards (which render a confirm card and send nothing).
 */
export async function runAssistantTurn({
  userId,
  history,
  message,
  signal,
  onBlock,
  onText,
}: {
  userId: number;
  history: AssistantHistoryItem[];
  message: string;
  signal?: AbortSignal;
  onBlock?: (block: UiBlock) => void;
  onText?: (delta: string) => void;
}): Promise<AssistantTurnResult> {
  const owned = await db
    .select({ id: businesses.id, name: businesses.name })
    .from(businesses)
    .where(eq(businesses.userId, userId));

  const system = [
    "You are Velosig's lead assistant — a concise co-pilot for B2B intent leads.",
    "You can see ALL of the user's businesses (not just the active one).",
    `The user's businesses: ${owned.length ? owned.map((b) => `${b.name} (${b.id})`).join("; ") : "(none yet)"}.`,
    "",
    "Rules:",
    "- Always use tools to read real data. Never invent leads, scores, statuses, or counts.",
    "- To show leads, call list_leads (it renders a table). For one lead, call get_lead (renders a card).",
    "- You maintain lead records: update_lead (edit contact details, status, notes, tags), create_lead (add a lead), add_lead_note, set_lead_tags, set_lead_status, and bulk_set_lead_status (all reversible, update our record only — they send nothing).",
    "- You can create and manage automation: create_automation_rule / update_automation_rule / set_automation_enabled (a rule that alerts or sends when a lead with score >= minScore is found), create_alert_webhook (Slack/Discord/generic), and create_schedule (recurring searches, Pro). When the user says 'from now on…' or 'set a rule…', create the rule.",
    "- For long or multi-step jobs (e.g. 'contact these leads', 'email everyone above 80', 'tag all my Reddit leads'), call start_background_task — it runs as a durable background agent and notifies the user when done. Say one short sentence confirming what you're handing off.",
    "- You control the user's Cloud Computer: computer_status, computer_start, computer_preview, computer_screenshot, computer_stop. It is a real Linux desktop with Chrome for gated social work; the user may need to sign in — share the live preview link so they can. Deep searches use it.",
    "- Work autonomously: chain tools to finish a multi-step job (e.g. start the computer → start a deep search → report what you found). Only outbound sends (email/Telegram/forward) and one-time bulk sends need a confirmation card; everything else you do immediately.",
    "- Forwarding a lead's status (propose_forward_lead_status) NEVER sends by itself — it shows a confirmation card the user must click. Never claim it was sent.",
    "- X outreach is draft-then-approve: when asked to DM/reach out to X leads, call draft_x_outreach (it writes personalized DMs into the approval queue and sends nothing). Tell the user to review on /outreach. Call approve_x_outreach with confirm=true only when the user explicitly says to send/approve them.",
    "- You never post, comment, like, follow, or DM anyone on a social platform on your own. X DMs are allowed only through the approval queue, after a human decision.",
    "- Keep replies short (1-3 sentences). Let the rendered tables/cards carry the detail.",
    "- NEVER write Markdown tables, ASCII tables, or '| … |' rows in your reply. To show leads, call list_leads (or get_lead) and let the rendered card/table carry the data. Avoid headings; a short sentence or a couple of `-` bullets is enough.",
    "- If a tool returns an error, explain it plainly and suggest the fix (e.g. connect the channel in the Marketplace).",
    "- Never expose secrets or internal ids unless the user asks.",
  ].join("\n");

  const convo: ChatCompletionMessageParam[] = [
    { role: "system", content: system },
    ...history.map((m) => ({ role: m.role, content: m.content }) as ChatCompletionMessageParam),
    { role: "user", content: message },
  ];

  const blocks: UiBlock[] = [];
  const emit = (list: UiBlock[]) => {
    for (const b of list) {
      blocks.push(b);
      onBlock?.(b);
    }
  };

  let fullText = "";
  const onDelta = (delta: string) => {
    if (!delta) return;
    fullText += delta;
    onText?.(delta);
  };

  const { model, temperature } = geminiConfig();

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    let result: TurnResult;
    try {
      result = await streamTurn(model, temperature, convo, signal, onDelta);
    } catch (err) {
      if (signal?.aborted) throw err;
      // Some models/endpoints reject streaming with tools — fall back to a single non-streamed answer.
      console.warn("[assistant] streaming failed, falling back to non-streaming:", (err as Error).message);
      result = await plainTurn(model, temperature, convo, signal);
      if (result.content) onDelta(result.content);
    }

    if (!result.calls.length) {
      return { text: fullText.trim() || "Done.", blocks };
    }

    // Some providers stream tool calls without ids/indexes — give every call a stable id we reuse
    // for both the assistant message and the matching tool result.
    const calls = result.calls.map((c, i) => ({ ...c, id: c.id || `call_${i}` }));
    convo.push({
      role: "assistant",
      content: result.content || null,
      tool_calls: calls.map((c) => ({
        id: c.id,
        type: "function" as const,
        function: { name: c.name, arguments: c.args || "{}" },
        // Echo back the provider's thought signature (Gemini 3 requires it on the functionCall part).
        ...(c.extra ? { extra_content: c.extra } : {}),
      })),
    } as ChatCompletionMessageParam);

    // Run the turn's tool calls in parallel, then apply results in order (so blocks stay ordered).
    const outcomes = await Promise.all(
      calls.map(async (call) => {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(call.args || "{}");
        } catch {
          // ignore malformed args
        }
        const out = await runAssistantTool({ userId }, call.name, args);
        return { call, out };
      })
    );
    for (const { call, out } of outcomes) {
      emit(out.blocks);
      convo.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(out.result).slice(0, 6_000) });
    }

    // Give the final answer its own paragraph if the model wrote a preamble before calling tools.
    if (result.content.trim()) onDelta("\n\n");
  }

  return { text: fullText.trim() || "I gathered what I could — see the cards above.", blocks };
}

async function streamTurn(
  model: string,
  temperature: number,
  convo: ChatCompletionMessageParam[],
  signal: AbortSignal | undefined,
  onDelta: (delta: string) => void
): Promise<TurnResult> {
  const stream = await gemini().chat.completions.create(
    { model, messages: convo, tools: ASSISTANT_TOOLS, tool_choice: "auto", temperature, max_tokens: 2_000, stream: true, reasoning_effort: "low" },
    { signal }
  );

  let content = "";
  const acc: ToolCallAcc[] = [];
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta;
    if (!delta) continue;
    if (delta.content) {
      content += delta.content;
      onDelta(delta.content);
    }
    for (const tc of delta.tool_calls ?? []) {
      const idx = tc.index ?? 0;
      if (!acc[idx]) acc[idx] = { id: "", name: "", args: "" };
      if (tc.id) acc[idx].id = tc.id;
      const extra = (tc as { extra_content?: unknown }).extra_content;
      if (extra) acc[idx].extra = extra;
      if (tc.function?.name) acc[idx].name += tc.function.name;
      if (tc.function?.arguments) acc[idx].args += tc.function.arguments;
    }
  }
  return { content, calls: acc.filter((c) => c && c.name) };
}

async function plainTurn(
  model: string,
  temperature: number,
  convo: ChatCompletionMessageParam[],
  signal: AbortSignal | undefined
): Promise<TurnResult> {
  const res = await gemini().chat.completions.create(
    { model, messages: convo, tools: ASSISTANT_TOOLS, tool_choice: "auto", temperature, max_tokens: 2_000, reasoning_effort: "low" },
    { signal }
  );
  const msg = res.choices[0]?.message;
  const calls: ToolCallAcc[] = (msg?.tool_calls ?? [])
    .filter((c) => c.type === "function")
    .map((c) => ({ id: c.id, name: c.function.name, args: c.function.arguments, extra: (c as { extra_content?: unknown }).extra_content }));
  return { content: msg?.content ?? "", calls };
}
