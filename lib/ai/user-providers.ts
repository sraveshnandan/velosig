import "server-only";

import OpenAI from "openai";
import { and, eq } from "drizzle-orm";
import { db, integrations } from "@/db";
import type { LlmTarget } from "@/lib/ai/gemini";
import { decryptProviderSecret } from "@/lib/ai/provider-secrets";
import { ASSISTANT_TOOLS } from "@/lib/ai/assistant/tool-schema";

/**
 * Bring-your-own-key (BYOK) AI providers.
 *
 * A user connects one OpenAI-compatible provider in the Marketplace (category "ai"), picks a model,
 * and from then on that key + model is tried first for their assistant chats and lead runs. The
 * platform keys stay in the chain behind it, so a revoked key or a provider outage never breaks a
 * run — it just falls back silently.
 *
 * Keys are stored as authenticated ciphertext in `integrations.config.apiKeyEncrypted` and are never
 * sent back to the browser (see redactIntegrationConfig).
 */

export type AiProviderId = "openai" | "google" | "cerebras" | "openrouter" | "groq";

export type AiProviderDef = {
  id: AiProviderId;
  name: string;
  baseUrl: string;
  /** Where the user gets a key. */
  keyUrl: string;
  /** Shown when the provider's /models endpoint is unavailable. */
  suggestedModels: string[];
  /** Providers whose models need the Gemini-style `reasoning_effort` hint. */
  geminiStyle?: boolean;
};

export const AI_PROVIDERS: Record<AiProviderId, AiProviderDef> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    keyUrl: "https://platform.openai.com/api-keys",
    suggestedModels: ["gpt-4.1", "gpt-4.1-mini", "o4-mini"],
  },
  google: {
    id: "google",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    keyUrl: "https://aistudio.google.com/apikey",
    suggestedModels: ["gemini-3.1-flash-lite", "gemini-3.8-flash"],
    geminiStyle: true,
  },
  cerebras: {
    id: "cerebras",
    name: "Cerebras",
    baseUrl: "https://api.cerebras.ai/v1",
    keyUrl: "https://cloud.cerebras.ai/",
    suggestedModels: ["qwen-3.8-27b", "gpt-oss-120b"],
  },
  groq: {
    id: "groq",
    name: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    keyUrl: "https://console.groq.com/keys",
    // Verified chat + tool-calling models. Groq also serves moderation ("*-safeguard-*" /
    // "*-prompt-guard-*"), speech and embedding models in the same /models list — those answer
    // with an empty message and can never drive the assistant, so they are never suggested.
    suggestedModels: ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "qwen/qwen3.8-27b"],
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    keyUrl: "https://openrouter.ai/settings/keys",
    suggestedModels: ["openai/gpt-4.1", "anthropic/claude-sonnet-4.5", "google/gemini-3.8-flash"],
  },
};

export function isAiProvider(provider: string): provider is AiProviderId {
  return Object.prototype.hasOwnProperty.call(AI_PROVIDERS, provider);
}

export type UserAiConnection = {
  provider: AiProviderId;
  name: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  geminiStyle: boolean;
};

function parseConnection(row: {
  provider: string;
  config: Record<string, unknown> | null;
}): UserAiConnection | null {
  const providerId = row.provider === "ai" ? String(row.config?.providerId ?? "") : row.provider;
  if (!isAiProvider(providerId)) return null;
  const def = AI_PROVIDERS[providerId];
  const encrypted = typeof row.config?.apiKeyEncrypted === "string" ? row.config.apiKeyEncrypted : "";
  const legacy = typeof row.config?.apiKey === "string" ? row.config.apiKey.trim() : "";
  let apiKey = legacy;
  try {
    if (encrypted) apiKey = decryptProviderSecret(encrypted);
  } catch (err) {
    console.error("[byok] could not decrypt saved AI provider key:", (err as Error).message);
    return null;
  }
  if (!apiKey) return null;
  const model =
    typeof row.config?.model === "string" && row.config.model.trim() ? row.config.model.trim() : def.suggestedModels[0];
  const baseUrl =
    typeof row.config?.baseUrl === "string" && row.config.baseUrl.trim() ? row.config.baseUrl.trim().replace(/\/+$/, "") : def.baseUrl;
  return { provider: providerId, name: def.name, apiKey, baseUrl, model, geminiStyle: !!def.geminiStyle };
}

/** All enabled BYOK AI connections for a user, newest first. */
export async function listUserAiConnections(userId: number): Promise<UserAiConnection[]> {
  const rows = await db
    .select({ provider: integrations.provider, config: integrations.config })
    .from(integrations)
    .where(and(eq(integrations.userId, userId), eq(integrations.category, "ai"), eq(integrations.enabled, true)))
    .orderBy(integrations.updatedAt)
    .limit(10);
  const out: UserAiConnection[] = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const parsed = parseConnection(rows[i]);
    if (parsed) out.push(parsed);
  }
  return out;
}

/** The user's connected AI provider, if any (the most recently updated enabled row wins). */
export async function getUserAiConnection(userId: number): Promise<UserAiConnection | null> {
  const all = await listUserAiConnections(userId);
  return all[0] ?? null;
}

/* ---------- runtime clients (cached, bounded) ---------- */

const clients = new Map<string, OpenAI>();
const CLIENT_CACHE_MAX = 20;
/** provider id → epoch ms until which the user's key is skipped after an auth/quota/timeout failure. */
const cooldowns = new Map<string, number>();
const COOLDOWN_MS = 120_000;

function clientFor(conn: UserAiConnection): OpenAI {
  const key = `${conn.baseUrl}|${conn.apiKey}`;
  const cached = clients.get(key);
  if (cached) return cached;
  const client = new OpenAI({ apiKey: conn.apiKey, baseURL: conn.baseUrl, timeout: 45_000, maxRetries: 0 });
  if (clients.size >= CLIENT_CACHE_MAX) {
    const oldest = clients.keys().next().value;
    if (oldest) clients.delete(oldest);
  }
  clients.set(key, client);
  return client;
}

/**
 * A runnable target for the shared LLM layer: the user's own provider + model, wired with
 * success/failure hooks so a revoked key is skipped for two minutes instead of being retried on
 * every single call.
 */
export type AssistantModelSelection = {
  source: "auto" | "platform" | "byok";
  provider?: string;
  model?: string;
};

function buildTarget(userId: number, conn: UserAiConnection, modelOverride?: string): LlmTarget {
  const model = modelOverride?.trim() || conn.model;
  const cooldownKey = `${userId}:${conn.provider}:${model}`;
  return {
    provider: conn.provider,
    client: clientFor(conn),
    model,
    temperature: Number(process.env.GEMINI_TEMPERATURE ?? "0.2") || 0.2,
    onSuccess: () => cooldowns.delete(cooldownKey),
    onFailure: (err) => {
      const status = (err as { status?: number }).status;
      if (
        status === 400 ||
        status === 401 ||
        status === 402 ||
        status === 403 ||
        status === 404 ||
        status === 413 ||
        status === 422 ||
        status === 429 ||
        (typeof status === "number" && status >= 500) ||
        !status
      ) {
        cooldowns.set(cooldownKey, Date.now() + COOLDOWN_MS);
      }
    },
  };
}

/**
 * Resolves the user's selected BYOK target (or active default when selection is "auto").
 * Returns null when "platform" is explicitly chosen or no BYOK key is active/healthy.
 */
export async function resolveUserAiTarget(
  userId: number | null | undefined,
  selection?: AssistantModelSelection
): Promise<LlmTarget | null> {
  if (userId == null) return null;
  if (selection?.source === "platform") return null;

  let conns: UserAiConnection[] = [];
  try {
    conns = await listUserAiConnections(userId);
  } catch (err) {
    console.warn("[byok] could not read AI provider settings:", (err as Error).message);
    return null;
  }
  if (!conns.length) return null;

  const chosen =
    selection?.source === "byok" && selection.provider
      ? conns.find((c) => c.provider === selection.provider)
      : conns[0];
  if (!chosen) return null;

  const model = selection?.source === "byok" && selection.model ? selection.model.trim() : chosen.model;
  const cooldownKey = `${userId}:${chosen.provider}:${model}`;
  if (Date.now() < (cooldowns.get(cooldownKey) ?? 0)) return null;

  return buildTarget(userId, chosen, model);
}

export async function getUserAiTarget(userId: number | null | undefined): Promise<LlmTarget | null> {
  return resolveUserAiTarget(userId);
}

/** One entry of a provider's model catalog, with the metadata some providers expose. */
export type ProviderModel = {
  id: string;
  /** Maximum prompt length the model accepts, when the provider reports it. */
  contextWindow?: number;
};

/**
 * Models that can never drive a chat turn. Providers mix these into the same /models list:
 * moderation/guard models answer with an empty message, speech and embedding models do not speak
 * the chat protocol at all. Offering them in the picker is how a user ends up with a model that
 * silently produces nothing.
 */
const NON_CHAT_MODEL_RE =
  /(^|\/)(whisper|guard|safeguard|prompt-guard|moderation|embed|text-embedding|whisper-large|audio|vision-only|tts|stt)|safeguard|prompt-guard|guard-|moderation|embedding|(^|\/)tts(-|$)|(^|\/)stt(-|$)/i;

/** True when a model id looks like a chat model that can call tools. */
export function isChatCapableModel(model: string): boolean {
  const id = model.trim();
  if (!id) return false;
  if (NON_CHAT_MODEL_RE.test(id)) return false;
  // Audio-only, speech and moderation families by prefix ("whisper-large-v3", "allam-2-7b", …).
  if (/^(whisper|allam|canopylabs)([-/]|$)/i.test(id)) return false;
  if (/^meta-llama\/llama-prompt-guard/i.test(id)) return false;
  return true;
}

/**
 * The assistant's prompt is roughly 3 700 tokens before any conversation history, so a model with
 * a smaller context window cannot hold it — the request is rejected before the model is reached.
 */
const MIN_CONTEXT_WINDOW = 8_192;

/**
 * Decides whether a catalog entry can drive the assistant, using the metadata the provider
 * reports (Groq and friends expose modalities, supported features and the context window) and
 * falling back to the id-based rules for providers that do not.
 */
function isUsableCatalogEntry(entry: ProviderModel & Record<string, unknown>): boolean {
  if (!isChatCapableModel(entry.id)) return false;

  const outputModalities = entry.output_modalities;
  if (Array.isArray(outputModalities) && outputModalities.length && !outputModalities.includes("text")) return false;

  const features = entry.supported_features;
  if (Array.isArray(features) && features.length && !features.includes("tools")) return false;

  const context = typeof entry.context_window === "number" ? entry.context_window : typeof entry.context_length === "number" ? entry.context_length : undefined;
  if (typeof context === "number" && context > 0 && context < MIN_CONTEXT_WINDOW) return false;

  return true;
}

/** Used by the Marketplace test button and the assistant's diagnostics. */
export async function listProviderModels(provider: AiProviderId, apiKey: string): Promise<{ models: string[]; details?: ProviderModel[]; error?: string }> {
  const def = AI_PROVIDERS[provider];
  try {
    const res = await fetch(`${def.baseUrl}/models`, {
      signal: AbortSignal.timeout(12_000),
      headers: { authorization: `Bearer ${apiKey}`, "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    });
    if (!res.ok) return { models: [], error: `Provider answered ${res.status}.` };
    const body = (await res.json()) as { data?: Array<Record<string, unknown>> };
    const entries = (body.data ?? [])
      .map((raw) => {
        const id = typeof raw.id === "string" ? raw.id.trim() : "";
        if (!id || id.length > 160) return null;
        const context =
          typeof raw.context_window === "number"
            ? raw.context_window
            : typeof raw.context_length === "number"
              ? raw.context_length
              : undefined;
        return { ...raw, id, contextWindow: context } as ProviderModel & Record<string, unknown>;
      })
      .filter((m): m is ProviderModel & Record<string, unknown> => m !== null)
      .sort((a, b) => a.id.localeCompare(b.id));

    // Chat models that can actually hold the assistant's prompt; non-chat ids stay out entirely.
    const usable = entries.filter(isUsableCatalogEntry).slice(0, 300);
    if (!usable.length) {
      return { models: [], error: "The provider returned no chat models — type the model id manually." };
    }
    const details = usable.map((m) => ({ id: m.id, contextWindow: m.contextWindow }));
    return { models: details.map((m) => m.id), details };
  } catch (err) {
    return { models: [], error: (err as Error).message || "Could not reach the provider." };
  }
}

/** The tool the connection test forces the model to call (part of the assistant's real tool set). */
const CONNECTION_CHECK_TOOL_NAME = "list_leads";

/** Turns a provider error into the message the user sees in the Marketplace. */
function describeTestFailure(providerName: string, model: string, status: number | undefined, message: string): string {
  if (status === 401) return "The provider rejected this API key.";
  if (status === 403) return "The provider refused this key — it may lack access to this model.";
  if (status === 404) return `Model "${model}" is not available on ${providerName}.`;
  if (status === 413) {
    return "The provider rejected the request as too large for this model. Pick a model with a bigger token limit — the assistant sends a large tool set.";
  }
  if (status === 429) return "The key works, but it is rate-limited / out of quota right now.";
  if (status === 400 || status === 422) return `The provider rejected the request: ${message.slice(0, 140)}`;
  return message;
}

/**
 * A real completion round-trip, so "Test connection" proves the key AND the selected model work.
 *
 * This sends the assistant's *real* request — all of its tools, not a toy schema — because the
 * difference is exactly what broke in production: a model that accepts a small request can still
 * be rejected for the assistant's full prompt ("request too large", HTTP 413), and a moderation
 * model answers with an empty message. Both now fail here, with a message that says what to pick
 * instead, instead of leaving the chat silent later.
 */
export async function testProviderModel(provider: AiProviderId, apiKey: string, model: string): Promise<{ ok: boolean; error?: string }> {
  const def = AI_PROVIDERS[provider];
  const client = new OpenAI({ apiKey, baseURL: def.baseUrl, timeout: 20_000, maxRetries: 0 });
  const base = {
    model,
    messages: [{ role: "user" as const, content: "Call the list_leads tool." }],
    tools: ASSISTANT_TOOLS,
    max_tokens: 512,
    temperature: 0,
    // Reasoning models spend part of the budget thinking; without this they can answer with an
    // empty message and look broken even though they work fine.
    ...(/gpt-oss/i.test(model) ? { reasoning_effort: "low" as const } : {}),
  };

  let res: Awaited<ReturnType<typeof client.chat.completions.create>>;
  try {
    res = await client.chat.completions.create({
      ...base,
      tool_choice: { type: "function", function: { name: CONNECTION_CHECK_TOOL_NAME } },
    });
  } catch (err) {
    const status = (err as { status?: number }).status;
    const message = (err as Error).message || "Connection test failed.";
    // Some OpenAI-compatible providers reject a forced tool choice. Retry with the automatic
    // mode before declaring the model unusable.
    if (status === 400 || status === 422) {
      try {
        res = await client.chat.completions.create({ ...base, tool_choice: "auto" });
      } catch (retryErr) {
        const retryStatus = (retryErr as { status?: number }).status;
        const retryMessage = (retryErr as Error).message || message;
        return { ok: false, error: describeTestFailure(def.name, model, retryStatus ?? status, retryMessage) };
      }
    } else {
      return { ok: false, error: describeTestFailure(def.name, model, status, message) };
    }
  }

  if (!res.choices.length) return { ok: false, error: "The provider returned no choices." };
  const message = res.choices[0]?.message;
  if (!message?.tool_calls?.length) {
    // A moderation/guard model answers with an empty message: it can never drive the assistant.
    const reasoning = (message as { reasoning?: string } | undefined)?.reasoning;
    if (!message?.content?.trim() && !reasoning?.trim()) {
      return {
        ok: false,
        error: "This model returned an empty reply — it is a moderation/classification model, not a chat model. Pick a chat model.",
      };
    }
    return { ok: false, error: "This model did not call a tool. Choose a model that supports function calling." };
  }
  return { ok: true };
}
