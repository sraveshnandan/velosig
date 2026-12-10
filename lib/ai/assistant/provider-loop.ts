import type OpenAI from "openai";
import type {
  ChatCompletionCreateParamsBase,
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionCreateParamsStreaming,
  ChatCompletionFunctionTool,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";

/**
 * The assistant's provider loop, isolated from everything app-specific.
 *
 * This module has NO runtime imports on purpose: it is loaded by the offline regression test
 * (`scripts/test-assistant-byok.ts`) with Node's native TypeScript stripping, which cannot resolve
 * path aliases or extensionless relative imports. The error classifier is injected by the caller
 * (`lib/ai/assistant/agent.ts` passes the real `isRecoverableLlmError`), so the tested code path is
 * exactly the one that runs in production.
 *
 * Why this exists: a user's own model (BYOK) must never be able to end the assistant turn. Every
 * provider failure — including "the model returned nothing" — has to move on to the next target
 * instead of throwing, and only the last target's error is allowed to surface.
 */

/** One tool call accumulated from a streamed reply. `extra` carries provider metadata (Gemini thought signatures). */
export type ToolCallAcc = { id: string; name: string; args: string; extra?: unknown };

/** One model turn: the text it produced and the tool calls it asked for. */
export type TurnResult = { content: string; calls: ToolCallAcc[] };

export type ProviderTarget = {
  client: OpenAI;
  model: string;
  temperature: number;
  isGeminiModel: boolean;
  /** Human-readable name used in logs ("byok:groq"). */
  label?: string;
};

export type AttemptOutcome =
  | { ok: true; result: TurnResult }
  | { ok: false; reason: "provider_error"; error: unknown }
  | { ok: false; reason: "empty_reply"; error?: undefined };

/**
 * A reply is only usable when it says something or asks for a tool. Reasoning-only models (e.g.
 * Groq's `openai/gpt-oss-safeguard-20b`) answer with an empty `content` and put everything in
 * `reasoning`; treating that as a success produced a blank assistant bubble.
 */
export function isUsableReply(result: TurnResult): boolean {
  return !!result.content.trim() || result.calls.length > 0;
}

/**
 * Models that spend their completion budget on reasoning tokens. Groq's `gpt-oss-*` models reason
 * before answering; with the default budget they can use the whole allowance on reasoning and
 * return an empty message. Asking for low reasoning effort keeps a real answer inside the budget.
 */
export function isReasoningModel(model: string): boolean {
  return /gpt-oss/i.test(model);
}

/** The request body shared by the streaming and non-streaming turns. */
function requestBody(
  model: string,
  convo: ChatCompletionMessageParam[],
  tools: ChatCompletionFunctionTool[],
  temperature: number,
  isGeminiModel: boolean,
  stream: true
): ChatCompletionCreateParamsStreaming;
function requestBody(
  model: string,
  convo: ChatCompletionMessageParam[],
  tools: ChatCompletionFunctionTool[],
  temperature: number,
  isGeminiModel: boolean,
  stream: false
): ChatCompletionCreateParamsNonStreaming;
function requestBody(
  model: string,
  convo: ChatCompletionMessageParam[],
  tools: ChatCompletionFunctionTool[],
  temperature: number,
  isGeminiModel: boolean,
  stream: boolean
): ChatCompletionCreateParamsBase {
  const lowReasoning = isGeminiModel || isReasoningModel(model);
  return {
    model,
    messages: convo,
    tools,
    tool_choice: "auto",
    temperature,
    max_tokens: 2_000,
    stream,
    ...(lowReasoning ? { reasoning_effort: "low" as const } : {}),
  };
}

/** Streams one model turn and collects its text and tool calls. */
export async function streamTurn(
  client: OpenAI,
  model: string,
  temperature: number,
  isGeminiModel: boolean,
  convo: ChatCompletionMessageParam[],
  tools: ChatCompletionFunctionTool[],
  signal: AbortSignal | undefined
): Promise<TurnResult> {
  const stream = await client.chat.completions.create(
    requestBody(model, convo, tools, temperature, isGeminiModel, true),
    { signal }
  );

  let content = "";
  const acc: ToolCallAcc[] = [];
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta;
    if (!delta) continue;
    if (delta.content) content += delta.content;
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

/** The same turn without streaming — the fallback for providers that fail mid-stream. */
export async function plainTurn(
  client: OpenAI,
  model: string,
  temperature: number,
  isGeminiModel: boolean,
  convo: ChatCompletionMessageParam[],
  tools: ChatCompletionFunctionTool[],
  signal: AbortSignal | undefined
): Promise<TurnResult> {
  const res = await client.chat.completions.create(
    requestBody(model, convo, tools, temperature, isGeminiModel, false),
    { signal }
  );
  const msg = res.choices[0]?.message;
  const calls: ToolCallAcc[] = (msg?.tool_calls ?? [])
    .filter((c) => c.type === "function")
    .map((c) => ({ id: c.id, name: c.function.name, args: c.function.arguments, extra: (c as { extra_content?: unknown }).extra_content }));
  return { content: msg?.content ?? "", calls };
}

/**
 * Runs one turn against one provider.
 *
 * - A provider error that is recoverable (401/403/404/413/429/5xx/timeout, …) fails over straight
 *   away: retrying the same model without streaming would fail identically and only wastes time.
 * - A non-recoverable error still gets one non-streaming attempt, because some providers fail only
 *   their SSE transport.
 * - A reply with neither text nor tool calls counts as a failed attempt, so the loop can move on to
 *   a model that can actually answer.
 */
export async function attemptProvider({
  target,
  convo,
  tools,
  signal,
  isRecoverable,
}: {
  target: ProviderTarget;
  convo: ChatCompletionMessageParam[];
  tools: ChatCompletionFunctionTool[];
  signal?: AbortSignal;
  isRecoverable: (err: unknown) => boolean;
}): Promise<AttemptOutcome> {
  const { client, model, temperature, isGeminiModel } = target;
  try {
    const result = await streamTurn(client, model, temperature, isGeminiModel, convo, tools, signal);
    if (!isUsableReply(result)) return { ok: false, reason: "empty_reply" };
    return { ok: true, result };
  } catch (streamErr) {
    if (signal?.aborted) throw streamErr;
    if (isRecoverable(streamErr)) return { ok: false, reason: "provider_error", error: streamErr };
    // Not clearly recoverable: the stream may have been the problem, so try it once without streaming.
    try {
      const result = await plainTurn(client, model, temperature, isGeminiModel, convo, tools, signal);
      if (!isUsableReply(result)) return { ok: false, reason: "empty_reply" };
      return { ok: true, result };
    } catch (plainErr) {
      if (signal?.aborted) throw plainErr;
      return { ok: false, reason: "provider_error", error: plainErr };
    }
  }
}

/** A short, user-safe explanation of why a provider failed. */
export function describeProviderFailure(err: unknown): string {
  const e = (err ?? {}) as { status?: number; message?: string; code?: string; error?: { message?: string; code?: string } };
  const status = e.status;
  const message = e.error?.message ?? e.message ?? String(err);
  if (status === 401) return "your provider rejected the API key";
  if (status === 403) return "your provider refused the request (key, model or plan not allowed)";
  if (status === 404) return "the selected model is not available on your provider";
  if (status === 413) return "the request was larger than your model's token budget (pick a model with a bigger limit)";
  if (status === 422) return "your provider rejected the request parameters";
  if (status === 429) return "your provider is rate-limiting this key";
  if (status && status >= 500) return "your provider is unavailable right now";
  return message.slice(0, 160);
}

/**
 * Turns a provider's function-call history into one plain-text message.
 *
 * Function-call parts carry provider-specific metadata — Gemini 3 requires a thought signature on
 * every functionCall part and answers HTTP 400 ("Function call is missing a thought_signature")
 * when it receives a tool call another provider authored. When the assistant hands a turn over to
 * a different provider (the user's own key ran out of quota mid-turn, for example), the tool
 * results are passed on as text instead, so the fallback provider can still answer.
 */
export function neutralizeToolTurn(messages: ChatCompletionMessageParam[]): ChatCompletionMessageParam | null {
  const lines: string[] = [];
  const pending = new Map<string, { name: string; args: string }>();

  for (const message of messages) {
    const role = (message as { role?: string }).role;
    if (role === "assistant") {
      for (const call of (message as { tool_calls?: Array<{ id?: string; function?: { name?: string; arguments?: string } }> }).tool_calls ?? []) {
        if (!call.id) continue;
        pending.set(call.id, { name: call.function?.name ?? "tool", args: call.function?.arguments ?? "{}" });
      }
      continue;
    }
    if (role === "tool") {
      const toolCallId = (message as { tool_call_id?: string }).tool_call_id ?? "";
      const call = pending.get(toolCallId);
      const content = typeof (message as { content?: unknown }).content === "string" ? (message as { content: string }).content : "";
      lines.push(`${call?.name ?? "tool"}(${call?.args ?? "{}"}) → ${content}`);
    }
  }

  if (!lines.length) return null;
  return {
    role: "user",
    content: `<tool_results>\n${lines.join("\n")}\n</tool_results>`,
  };
}
