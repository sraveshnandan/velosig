import "server-only";

import OpenAI from "openai";
import { and, eq } from "drizzle-orm";
import { db, integrations } from "@/db";
import type { LlmTarget } from "@/lib/ai/gemini";
import { decryptProviderSecret } from "@/lib/ai/provider-secrets";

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
    suggestedModels: ["llama-3.3-70b-versatile"],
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

/** The user's connected AI provider, if any (the most recently updated enabled row wins). */
export async function getUserAiConnection(userId: number): Promise<UserAiConnection | null> {
  const rows = await db
    .select({ provider: integrations.provider, config: integrations.config })
    .from(integrations)
    .where(and(eq(integrations.userId, userId), eq(integrations.category, "ai"), eq(integrations.enabled, true)))
    .orderBy(integrations.updatedAt)
    .limit(10);
  for (let i = rows.length - 1; i >= 0; i--) {
    const parsed = parseConnection(rows[i]);
    if (parsed) return parsed;
  }
  return null;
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
export async function getUserAiTarget(userId: number | null | undefined): Promise<LlmTarget | null> {
  if (userId == null) return null;
  let conn: UserAiConnection | null = null;
  try {
    conn = await getUserAiConnection(userId);
  } catch (err) {
    console.warn("[byok] could not read AI provider settings:", (err as Error).message);
    return null;
  }
  if (!conn) return null;
  const cooldownKey = `${userId}:${conn.provider}`;
  const coolingUntil = cooldowns.get(cooldownKey) ?? 0;
  if (Date.now() < coolingUntil) return null;

  return {
    provider: conn.provider,
    client: clientFor(conn),
    model: conn.model,
    temperature: Number(process.env.GEMINI_TEMPERATURE ?? "0.2") || 0.2,
    onSuccess: () => cooldowns.delete(cooldownKey),
    onFailure: (err) => {
      const status = (err as { status?: number }).status;
      // Cool down this user's key only; one user's quota/error cannot affect other accounts.
      if (status === 400 || status === 401 || status === 402 || status === 403 || status === 404 || status === 429 || (typeof status === "number" && status >= 500) || !status) {
        cooldowns.set(cooldownKey, Date.now() + COOLDOWN_MS);
      }
    },
  };
}

/** Used by the Marketplace test button and the assistant's diagnostics. */
export async function listProviderModels(provider: AiProviderId, apiKey: string): Promise<{ models: string[]; error?: string }> {
  const def = AI_PROVIDERS[provider];
  try {
    const res = await fetch(`${def.baseUrl}/models`, {
      signal: AbortSignal.timeout(12_000),
      headers: { authorization: `Bearer ${apiKey}`, "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    });
    if (!res.ok) return { models: [], error: `Provider answered ${res.status}.` };
    const body = (await res.json()) as { data?: Array<{ id?: string }> };
    const models = (body.data ?? [])
      .map((m) => m.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 160)
      .sort()
      .slice(0, 300);
    if (!models.length) return { models: [], error: "The provider returned no models — type the model id manually." };
    return { models };
  } catch (err) {
    return { models: [], error: (err as Error).message || "Could not reach the provider." };
  }
}

/** A real completion round-trip, so "Test connection" proves the key AND the selected model work. */
export async function testProviderModel(provider: AiProviderId, apiKey: string, model: string): Promise<{ ok: boolean; error?: string }> {
  const def = AI_PROVIDERS[provider];
  try {
    const client = new OpenAI({ apiKey, baseURL: def.baseUrl, timeout: 20_000, maxRetries: 0 });
    const res = await client.chat.completions.create({
      model,
      messages: [{ role: "user", content: "Call the connection_check function with ok set to true." }],
      tools: [
        {
          type: "function",
          function: {
            name: "connection_check",
            description: "Confirm this model can call Velosig tools.",
            parameters: {
              type: "object",
              properties: { ok: { type: "boolean" } },
              required: ["ok"],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "connection_check" } },
      max_tokens: 48,
      temperature: 0,
    });
    if (!res.choices.length) return { ok: false, error: "The provider returned no choices." };
    if (!res.choices[0]?.message?.tool_calls?.length) {
      return { ok: false, error: "This model did not call a tool. Choose a model that supports function calling." };
    }
    return { ok: true };
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 401) return { ok: false, error: "The provider rejected this API key." };
    if (status === 404) return { ok: false, error: `Model "${model}" is not available on ${def.name}.` };
    if (status === 429) return { ok: false, error: "The key works, but it is rate-limited / out of quota right now." };
    return { ok: false, error: (err as Error).message || "Connection test failed." };
  }
}
