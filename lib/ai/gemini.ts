import "server-only";
import OpenAI from "openai";
import type { ChatCompletionFunctionTool } from "openai/resources/chat/completions";
import type { z } from "zod";
import type {
  ChatCompletionContentPart,
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";

/**
 * Gemini (Google) via its OpenAI-compatible endpoint. Server-only: the key never reaches the browser.
 *
 * Env:
 *   GEMINI_API_KEY          required
 *   GEMINI_BASE_URL         default https://generativelanguage.googleapis.com/v1beta/openai/
 *   GEMINI_MODEL            default gemini-3.8-flash
 *   GEMINI_TEMPERATURE      default 0.2
 *   GEMINI_VISION           default true (set false to disable image input)
 */

const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
const DEFAULT_MODEL = "gemini-3.1-flash-lite";
const FALLBACK_MODELS = ["gemini-3.1-flash-lite", "gemini-3.8-flash"];

const DEFAULT_CEREBRAS_BASE_URL = "https://api.cerebras.ai/v1";
const DEFAULT_CEREBRAS_MODEL = "qwen-3.8-27b";
const DEFAULT_CEREBRAS_ASSISTANT_MODEL = "gpt-oss-120b";

export type GeminiConfig = {
  apiKey: string;
  baseURL: string;
  model: string;
  temperature: number;
};

export function geminiConfig(): GeminiConfig {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  return {
    apiKey,
    baseURL: (process.env.GEMINI_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, ""),
    model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
    temperature: Number(process.env.GEMINI_TEMPERATURE ?? "0.2") || 0.2,
  };
}

export function optionalGeminiConfig(): GeminiConfig | null {
  try {
    return geminiConfig();
  } catch {
    return null;
  }
}

export function cerebrasConfig() {
  const apiKey = process.env.CEREBRAS_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseURL: (process.env.CEREBRAS_BASE_URL || DEFAULT_CEREBRAS_BASE_URL).replace(/\/+$/, ""),
    model: process.env.CEREBRAS_MODEL || DEFAULT_CEREBRAS_MODEL,
    assistantModel: process.env.CEREBRAS_ASSISTANT_MODEL || DEFAULT_CEREBRAS_ASSISTANT_MODEL,
    temperature: Number(process.env.GEMINI_TEMPERATURE ?? "0.2") || 0.2,
  };
}

let client: OpenAI | null = null;
let cerebrasClient: OpenAI | null = null;
let geminiCooldownUntil = 0;
let cerebrasCooldownUntil = 0;
let geminiFailStreak = 0;
let cerebrasFailStreak = 0;

function isGeminiCoolingDown() {
  return Date.now() < geminiCooldownUntil;
}

function isCerebrasCoolingDown() {
  return Date.now() < cerebrasCooldownUntil;
}

/** 60 s after the first failure, doubling per consecutive failure, capped at 5 min. */
function cooldownFor(streak: number) {
  return Math.min(60_000 * 2 ** Math.max(0, streak - 1), 300_000);
}

function noteGeminiSuccess() {
  geminiFailStreak = 0;
  geminiCooldownUntil = 0;
}

function noteCerebrasSuccess() {
  cerebrasFailStreak = 0;
  cerebrasCooldownUntil = 0;
}

function noteGeminiFailure(err: unknown) {
  if (isRecoverableLlmError(err)) {
    geminiFailStreak++;
    geminiCooldownUntil = Date.now() + cooldownFor(geminiFailStreak);
  }
}

function noteCerebrasFailure(err: unknown) {
  if (isRecoverableLlmError(err)) {
    cerebrasFailStreak++;
    cerebrasCooldownUntil = Date.now() + cooldownFor(cerebrasFailStreak);
  }
}

function noteSuccess(provider: "gemini" | "cerebras") {
  if (provider === "gemini") noteGeminiSuccess();
  else noteCerebrasSuccess();
}

export function gemini() {
  if (!client) {
    const { apiKey, baseURL } = geminiConfig();
    // maxRetries: 0 so 429/503 fails over to fallback models / Cerebras immediately without SDK backoff delays.
    client = new OpenAI({ apiKey, baseURL, timeout: 45_000, maxRetries: 0 });
  }
  return client;
}

export function cerebras() {
  const cfg = cerebrasConfig();
  if (!cfg) return null;
  if (!cerebrasClient) {
    cerebrasClient = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: 15_000, maxRetries: 0 });
  }
  return cerebrasClient;
}

export function isGemini(model: string) {
  return /^gemini/i.test(model);
}

/**
 * True when the provider stalled instead of answering: SDK request timeout, socket/DNS stall or a
 * gateway timeout. These are transient — retrying (or failing over) is the right move.
 */
export function isTimeoutError(err: unknown): boolean {
  const e = (err ?? {}) as {
    name?: string;
    code?: string;
    message?: string;
    cause?: { code?: string; message?: string };
  };
  const message = `${e.message ?? String(err)} ${e.cause?.message ?? ""}`;
  const markers = `${e.name ?? ""} ${e.code ?? ""} ${e.cause?.code ?? ""} ${message}`;
  return /APIConnectionTimeoutError|TimeoutError|Request timed out|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT|timed?\s*out|timeout/i.test(
    markers
  );
}

/**
 * True when a provider error means "this target cannot answer right now, try the next one".
 *
 * 413 and 422 are included on purpose: OpenAI-compatible providers (Groq in particular) reject a
 * request whose prompt is larger than the model's token-per-minute budget with HTTP 413
 * `rate_limit_exceeded` ("Request too large ... TPM: Limit 2000, Requested 4090"). Treating that as
 * a hard failure meant a user's own model took the whole assistant turn down with it, instead of
 * falling back to the platform models behind it.
 */
export function isRecoverableLlmError(err: unknown): boolean {
  if (isTimeoutError(err)) return true;
  const status = (err as { status?: number })?.status;
  if (
    status === 400 ||
    status === 401 ||
    status === 402 ||
    status === 403 ||
    status === 404 ||
    status === 413 ||
    status === 422 ||
    status === 429 ||
    (typeof status === "number" && status >= 500)
  )
    return true;
  const msg = (err as Error)?.message || String(err);
  return /NOT_FOUND|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|no longer available|rate limit|rate_limit_exceeded|request too large|too many tokens|tokens per minute|context length|maximum context|ECONNRESET|ECONNREFUSED|fetch failed|Connection error|socket hang up|invalid[_ ]api[_ ]key|unauthorized|forbidden|permission denied/i.test(
    msg
  );
}

/**
 * One runnable model endpoint. Platform targets use `provider` "gemini"/"cerebras" (their health is
 * tracked with a shared cooldown); BYOK targets pass their own id plus `onSuccess`/`onFailure` hooks
 * so a revoked user key is skipped instead of retried on every call.
 */
export type LlmTarget = {
  provider: string;
  client: OpenAI;
  model: string;
  temperature: number;
  onSuccess?: () => void;
  onFailure?: (err: unknown) => void;
};

function noteTargetSuccess(target: LlmTarget) {
  if (target.onSuccess) target.onSuccess();
  else noteSuccess(target.provider === "cerebras" ? "cerebras" : "gemini");
}

function noteTargetFailure(target: LlmTarget, err: unknown) {
  if (target.onFailure) target.onFailure(err);
  else if (target.provider === "cerebras") noteCerebrasFailure(err);
  else noteGeminiFailure(err);
}

function dedupeTargets(targets: LlmTarget[]): LlmTarget[] {
  const seen = new Set<string>();
  return targets.filter((t) => {
    const key = `${t.provider}:${t.model}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Pulls the JSON object out of a model reply (tolerates code fences / stray prose). */
export function extractJson(content: string): unknown {
  const cleaned = content.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object found in the reply");
  return JSON.parse(cleaned.slice(start, end + 1));
}

/**
 * One Gemini call that must return JSON matching `schema`. Invalid JSON is retried once with the
 * validation error; a second failure returns null (the caller skips that item).
 * API errors (auth, rate limit, abort) are thrown.
 */
export async function geminiJson<S extends z.ZodType>(
  schema: S,
  system: string,
  user: string,
  {
    signal,
    maxTokens = 8_000,
    preferFast = false,
    targets: byokTargets = [],
  }: { signal?: AbortSignal; maxTokens?: number; preferFast?: boolean; targets?: LlmTarget[] } = {}
): Promise<z.infer<S> | null> {
  const gCfg = optionalGeminiConfig();
  const cCfg = cerebrasConfig();
  const cClient = cerebras();

  const geminiTargets: LlmTarget[] = gCfg
    ? [gCfg.model, ...FALLBACK_MODELS.filter((m) => m !== gCfg.model)].map((m) => ({
        provider: "gemini",
        client: gemini(),
        model: m,
        temperature: gCfg.temperature,
      }))
    : [];
  const cerebrasTargets: LlmTarget[] =
    cCfg && cClient ? [{ provider: "cerebras", client: cClient, model: cCfg.model, temperature: cCfg.temperature }] : [];

  const platformTargets =
    (preferFast && !isCerebrasCoolingDown()) || (isGeminiCoolingDown() && cerebrasTargets.length > 0 && !isCerebrasCoolingDown())
      ? [...cerebrasTargets, ...geminiTargets]
      : [...geminiTargets, ...cerebrasTargets];
  // The user's own key goes first, with the platform models as a safety net behind it.
  const targets = dedupeTargets([...byokTargets, ...platformTargets]);
  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];

  for (let tIdx = 0; tIdx < targets.length; tIdx++) {
    const target = targets[tIdx];
    try {
      const attemptMessages = [...messages];
      for (let attempt = 0; attempt < 2; attempt++) {
        const params: ChatCompletionCreateParamsNonStreaming = {
          model: target.model,
          messages: attemptMessages,
          max_tokens: maxTokens,
          temperature: target.temperature,
        };
        const res = await target.client.chat.completions.create(params, { signal });
        noteTargetSuccess(target);
        const message = res.choices[0]?.message;
        const content = message?.content ?? "";

        let error: string;
        try {
          const parsed = schema.safeParse(extractJson(content));
          if (parsed.success) return parsed.data;
          error = zIssues(parsed.error);
        } catch (err) {
          error = (err as Error).message;
        }

        if (attempt === 0) {
          console.warn(`[llmJson:${target.provider}:${target.model}] invalid JSON, retrying once:`, error);
          if (message) attemptMessages.push(message as ChatCompletionMessageParam);
          attemptMessages.push({
            role: "user",
            content: `Your reply was not valid JSON for the required shape (${error}). Reply again with ONLY the corrected JSON object.`,
          });
        } else {
          console.warn(`[llmJson:${target.provider}:${target.model}] invalid JSON twice, skipping:`, error);
        }
      }
      if (tIdx < targets.length - 1) continue;
      return null;
    } catch (apiErr) {
      if (signal?.aborted) throw apiErr;
      noteTargetFailure(target, apiErr);
      const errMsg = (apiErr as Error)?.message || String(apiErr);
      if (isRecoverableLlmError(apiErr) && tIdx < targets.length - 1) {
        console.warn(`[llmJson] ${target.provider}:${target.model} failed (${errMsg.slice(0, 80)}…), falling back…`);
        continue;
      }
      throw apiErr;
    }
  }
  return null;
}

function zIssues(err: z.ZodError) {
  return err.issues
    .slice(0, 5)
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}

/* ---------- Vision ---------- */

let visionDisabled = process.env.GEMINI_VISION === "false";

export function visionEnabled() {
  return !visionDisabled;
}

/** True when an API error means "this model doesn't take image input". Disables vision. */
export function handleVisionError(err: unknown) {
  const e = err as { status?: number; message?: string };
  if (e?.status === 400 && /image|vision|multimodal|image_url|content type|unsupported/i.test(e.message ?? "")) {
    console.warn("[gemini] model rejected image input — falling back to page text:", e.message);
    visionDisabled = true;
    return true;
  }
  return false;
}

export function imagePart(image: { image: string; mime: string }): ChatCompletionContentPart {
  return { type: "image_url", image_url: { url: `data:${image.mime};base64,${image.image}` } };
}

/**
 * Non-streaming chat completion with automatic Gemini model fallback and Cerebras failover
 * on 503/429/UNAVAILABLE errors.
 */
export async function chatCompletionWithFallback(
  params: ChatCompletionCreateParamsNonStreaming,
  { signal, targets: byokTargets = [] }: { signal?: AbortSignal; targets?: LlmTarget[] } = {}
) {
  const gCfg = optionalGeminiConfig();
  const modelsToTry = gCfg ? [params.model, ...FALLBACK_MODELS.filter((m) => m !== params.model)] : [];
  const cCfg = cerebrasConfig();
  const cClient = cerebras();

  const gTargets: LlmTarget[] = gCfg
    ? modelsToTry.map((m) => ({
        provider: "gemini",
        client: gemini(),
        model: m,
        temperature: params.temperature ?? gCfg.temperature,
      }))
    : [];
  const cTargets: LlmTarget[] =
    cCfg && cClient
      ? [{ provider: "cerebras", client: cClient, model: cCfg.assistantModel, temperature: cCfg.temperature }]
      : [];
  const platformTargets =
    isGeminiCoolingDown() && cTargets.length > 0 && !isCerebrasCoolingDown()
      ? [...cTargets, ...gTargets]
      : [...gTargets, ...cTargets];
  const targets = dedupeTargets([...byokTargets, ...platformTargets]);

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    try {
      const res = await t.client.chat.completions.create({ ...params, model: t.model, temperature: t.temperature }, { signal });
      noteTargetSuccess(t);
      return res;
    } catch (err) {
      if (signal?.aborted) throw err;
      noteTargetFailure(t, err);
      if (isRecoverableLlmError(err) && i < targets.length - 1) {
        console.warn(`[llm] ${t.provider}:${t.model} unavailable (${(err as Error).message.slice(0, 80)}), failing over…`);
        continue;
      }
      throw err;
    }
  }
  throw new Error("All LLM providers failed");
}

/** One JSON answer about a screenshot (+ optional page text). Returns null if the reply is unusable. */
export async function geminiLookJson<S extends z.ZodType>(
  schema: S,
  system: string,
  text: string,
  image: { image: string; mime: string } | null,
  { signal, targets: byokTargets = [] }: { signal?: AbortSignal; targets?: LlmTarget[] } = {}
): Promise<z.infer<S> | null> {
  const gCfg = optionalGeminiConfig();
  const modelsToTry = gCfg ? [gCfg.model, ...FALLBACK_MODELS.filter((m) => m !== gCfg.model)] : [];
  const temperature = gCfg?.temperature ?? 0.2;
  const withImage = !!image && visionEnabled();
  const cCfg = cerebrasConfig();
  const cClient = cerebras();

  // Try the user's provider first. Vision-capable models can read screenshots directly; text-only
  // models may reject the image, in which case Gemini's platform vision fallback still runs.
  for (const target of byokTargets) {
    try {
      const res = await target.client.chat.completions.create(
        {
          model: target.model,
          max_tokens: 2_000,
          temperature: target.temperature,
          messages: [
            { role: "system", content: system },
            { role: "user", content: withImage ? [{ type: "text", text }, imagePart(image!)] : text },
          ],
        },
        { signal }
      );
      noteTargetSuccess(target);
      const parsed = schema.safeParse(extractJson(res.choices[0]?.message?.content ?? ""));
      if (parsed.success) return parsed.data;
    } catch (err) {
      if (signal?.aborted) throw err;
      noteTargetFailure(target, err);
      console.warn(`[geminiLookJson] BYOK ${target.provider}:${target.model} failed; falling back to platform vision`, (err as Error).message);
    }
  }

  for (const model of modelsToTry) {
    const params: ChatCompletionCreateParamsNonStreaming = {
      model,
      max_tokens: 2_000,
      temperature,
      messages: [
        { role: "system", content: system },
        { role: "user", content: withImage ? [{ type: "text", text }, imagePart(image!)] : text },
      ],
    };
    try {
      const res = await gemini().chat.completions.create(params, { signal });
      noteGeminiSuccess();
      const parsed = schema.safeParse(extractJson(res.choices[0]?.message?.content ?? ""));
      return parsed.success ? parsed.data : null;
    } catch (err) {
      if (withImage && handleVisionError(err)) return geminiLookJson(schema, system, text, null, { signal });
      const errMsg = (err as Error)?.message || String(err);
      if (isRecoverableLlmError(err) && model !== modelsToTry[modelsToTry.length - 1]) {
        console.warn(`[geminiLookJson] Model ${model} failed (${errMsg.slice(0, 80)}…), retrying with fallback…`);
        continue;
      }
      if (isRecoverableLlmError(err) && cCfg && cClient) {
        console.warn(`[geminiLookJson] All Gemini models unavailable, failing over to Cerebras text analysis…`);
        const res = await cClient.chat.completions.create(
          {
            model: cCfg.model,
            max_tokens: 2_000,
            temperature: cCfg.temperature,
            messages: [
              { role: "system", content: system },
              { role: "user", content: text },
            ],
          },
          { signal }
        );
        noteCerebrasSuccess();
        const parsed = schema.safeParse(extractJson(res.choices[0]?.message?.content ?? ""));
        return parsed.success ? parsed.data : null;
      }
      throw err;
    }
  }
  return null;
}

/* ---------- Official tools ---------- */

/** Gemini has no Kimi-style "official tools" / Formula API. Returns an empty set. */
export type OfficialTools = { tools: ChatCompletionFunctionTool[]; routes: Map<string, string> };

let officialCache: Promise<OfficialTools> | null = null;

export function loadOfficialTools(..._args: unknown[]): Promise<OfficialTools> {
  void _args;
  if (!officialCache) {
    officialCache = Promise.resolve({ tools: [], routes: new Map() });
  }
  return officialCache;
}

export async function callOfficialTool(..._args: unknown[]): Promise<string> {
  void _args;
  throw new Error("Gemini does not support official tools.");
}
