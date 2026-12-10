"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, integrations, type Integration } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { testTelegramConnection } from "@/lib/integrations/telegram";
import { testWhatsAppConnection, type WhatsAppConfig } from "@/lib/integrations/whatsapp";
import { sendTestAlert } from "@/lib/alerts/webhook";
import { AI_PROVIDERS, isAiProvider, listProviderModels, testProviderModel, type ProviderModel } from "@/lib/ai/user-providers";
import { decryptProviderSecret, encryptProviderSecret, redactIntegrationConfig } from "@/lib/ai/provider-secrets";

const integrationSchema = z.object({
  id: z.string().uuid().optional(),
  provider: z.string().trim().min(1),
  category: z.string().trim().min(1),
  enabled: z.boolean().default(true),
  config: z.record(z.string(), z.unknown()),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function getIntegrationsAction(): Promise<{ integrations: Integration[]; error?: string }> {
  const user = await getDbUser();
  if (!user) return { integrations: [], error: "Unauthorized" };

  try {
    const list = await db
      .select()
      .from(integrations)
      .where(eq(integrations.userId, user.id))
      .orderBy(integrations.createdAt);
    // Never serialize saved credentials into a Server Component prop. The browser only needs to
    // know that a key is configured; it can replace the key, but it can never read it back.
    return {
      integrations: list.map((item) => ({
        ...item,
        config: redactIntegrationConfig(item.config),
        metadata: item.metadata ? redactIntegrationConfig(item.metadata) : null,
      })),
    };
  } catch (err) {
    return { integrations: [], error: (err as Error).message };
  }
}

export async function saveIntegrationAction(
  data: z.infer<typeof integrationSchema>
): Promise<{ success: boolean; id?: string; error?: string; warning?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  const parsed = integrationSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid configuration" };
  }

  const { id, provider, category, enabled, config, metadata } = parsed.data;

  try {
    if (category === "ai") {
      if (!isAiProvider(provider)) return { success: false, error: "Choose a supported AI provider." };
      const model = typeof config.model === "string" ? config.model.trim() : "";
      const apiKey = typeof config.apiKey === "string" ? config.apiKey.trim() : "";
      if (!model || model.length > 160 || /[\u0000-\u001f]/.test(model)) return { success: false, error: "Enter a valid model id (up to 160 characters)." };
      if (apiKey.length > 4_096) return { success: false, error: "The API key is too long." };

      const [byProvider] = await db
        .select()
        .from(integrations)
        .where(and(eq(integrations.userId, user.id), eq(integrations.provider, provider), eq(integrations.category, "ai")))
        .limit(1);
      const existing = byProvider;
      const existingConfig = (existing?.config ?? {}) as Record<string, unknown>;
      const apiKeyEncrypted = apiKey ? encryptProviderSecret(apiKey) : existingConfig.apiKeyEncrypted;
      if (typeof apiKeyEncrypted !== "string") return { success: false, error: "Enter an API key to connect this provider." };

      // Never store a key+model pair that cannot answer. A moderation model, a model the account
      // does not have, or one whose token budget is too small for the assistant's prompt all pass a
      // plain "save" and then leave the assistant silent — so the pair is proven here, on the server.
      let keyToTest = apiKey;
      if (!keyToTest) {
        try {
          keyToTest = decryptProviderSecret(apiKeyEncrypted);
        } catch {
          return { success: false, error: "The saved key could not be read. Enter the API key again." };
        }
      }
      const test = await testProviderModel(provider, keyToTest, model);
      let warning: string | undefined;
      if (!test.ok) {
        const transient =
          /rate[ _-]?limit|out of quota|unavailable right now|fetch failed|timeout|timed out|ECONNRESET|socket hang up|overloaded/i.test(
            test.error ?? ""
          );
        if (!transient) return { success: false, error: test.error ?? "This key and model could not complete a test request." };
        // The provider is having a moment: save it, but say so.
        warning = `Saved, but the connection test did not pass right now: ${test.error}`;
      }

      // Only one user-selected model/provider is active at a time; save the switch atomically.
      const savedId = await db.transaction(async (tx) => {
        await tx
          .update(integrations)
          .set({ enabled: false })
          .where(and(eq(integrations.userId, user.id), eq(integrations.category, "ai")));
        if (existing) {
          await tx
            .update(integrations)
            .set({ provider, category: "ai", enabled: true, config: { apiKeyEncrypted, model }, metadata: {} })
            .where(and(eq(integrations.id, existing.id), eq(integrations.userId, user.id)));
          return existing.id;
        }
        const [created] = await tx
          .insert(integrations)
          .values({ userId: user.id, provider, category: "ai", enabled: true, config: { apiKeyEncrypted, model }, metadata: {} })
          .returning({ id: integrations.id });
        return created.id;
      });
      revalidatePath("/marketplace");
      return { success: true, id: savedId, warning };
    }

    if (id) {
      const [existing] = await db
        .select()
        .from(integrations)
        .where(and(eq(integrations.id, id), eq(integrations.userId, user.id)));
      if (!existing) return { success: false, error: "Integration not found" };
      const existingConfig = (existing.config ?? {}) as Record<string, unknown>;
      const mergedConfig: Record<string, unknown> = { ...existingConfig, ...config };
      for (const [field, value] of Object.entries(existingConfig)) {
        if (/api.?key|secret|token|password|credential/i.test(field)) {
          const incoming = mergedConfig[field];
          if (typeof incoming !== "string" || !incoming.trim()) mergedConfig[field] = value;
        }
      }

      await db
        .update(integrations)
        .set({
          provider,
          category,
          enabled,
          config: mergedConfig,
          metadata: metadata ?? {},
        })
        .where(eq(integrations.id, id));

      revalidatePath("/marketplace");
      return { success: true, id };
    }

    const [created] = await db
      .insert(integrations)
      .values({
        userId: user.id,
        provider,
        category,
        enabled,
        config,
        metadata: metadata ?? {},
      })
      .returning({ id: integrations.id });

    revalidatePath("/marketplace");
    return { success: true, id: created.id };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

export async function deleteIntegrationAction(id: string): Promise<{ success: boolean; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  try {
    await db
      .delete(integrations)
      .where(and(eq(integrations.id, id), eq(integrations.userId, user.id)));
    revalidatePath("/marketplace");
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

async function savedAiKey(userId: number, provider: string, supplied: unknown): Promise<string> {
  const typed = typeof supplied === "string" ? supplied.trim() : "";
  if (typed) return typed;
  if (!isAiProvider(provider)) return "";
  const [row] = await db
    .select({ config: integrations.config })
    .from(integrations)
    .where(and(eq(integrations.userId, userId), eq(integrations.provider, provider), eq(integrations.category, "ai")))
    .limit(1);
  const encrypted = row?.config?.apiKeyEncrypted;
  if (typeof encrypted !== "string") return "";
  try {
    return decryptProviderSecret(encrypted);
  } catch {
    return "";
  }
}

export async function listAiModelsAction(
  provider: string,
  apiKey: string
): Promise<{ success: boolean; models?: string[]; details?: ProviderModel[]; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };
  if (!isAiProvider(provider)) return { success: false, error: "Unsupported AI provider." };
  const key = await savedAiKey(user.id, provider, apiKey);
  if (!key) return { success: false, error: "Enter an API key first." };
  const result = await listProviderModels(provider, key);
  return result.models.length
    ? { success: true, models: result.models, details: result.details }
    : { success: false, error: result.error || "No models were returned." };
}

export async function testIntegrationAction(
  provider: string,
  config: Record<string, unknown>
): Promise<{ success: boolean; message?: string; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  if (isAiProvider(provider)) {
    const apiKey = await savedAiKey(user.id, provider, config.apiKey);
    const model = typeof config.model === "string" ? config.model.trim() : "";
    if (!apiKey) return { success: false, error: "Enter an API key first." };
    if (!model) return { success: false, error: "Choose or enter a model id." };
    const result = await testProviderModel(provider, apiKey, model);
    return result.ok
      ? { success: true, message: `${AI_PROVIDERS[provider].name} · ${model} passed the tool-calling check.` }
      : { success: false, error: result.error };
  }

  if (provider === "telegram") {
    const botToken = String(config.botToken ?? "").trim();
    const chatId = String(config.chatId ?? "").trim();
    if (!botToken || !chatId) {
      return { success: false, error: "Bot token and Chat ID are required." };
    }
    const res = await testTelegramConnection(botToken, chatId);
    if (!res.ok) return { success: false, error: res.error || "Connection test failed." };
    return { success: true, message: "Telegram test message sent successfully!" };
  }

  if (provider === "whatsapp") {
    const cfg: WhatsAppConfig = {
      phoneNumberId: String(config.phoneNumberId ?? "").trim(),
      accessToken: String(config.accessToken ?? "").trim(),
      toNumber: String(config.toNumber ?? "").trim(),
      templateName: String(config.templateName ?? "").trim(),
      templateLanguage: String(config.templateLanguage ?? "").trim() || undefined,
    };
    if (!cfg.phoneNumberId || !cfg.accessToken || !cfg.toNumber || !cfg.templateName) {
      return { success: false, error: "Phone Number ID, Access Token, recipient number and template name are required." };
    }
    const res = await testWhatsAppConnection(cfg);
    if (!res.ok) return { success: false, error: res.error || "WhatsApp test failed." };
    return { success: true, message: "WhatsApp template sent successfully!" };
  }

  if (provider === "slack" || provider === "discord") {
    const webhookUrl = String(config.webhookUrl ?? "").trim();
    if (!webhookUrl) return { success: false, error: "Webhook URL is required." };
    const res = await sendTestAlert(webhookUrl, provider as "slack" | "discord");
    if (!res.success) return { success: false, error: res.error || "Webhook ping failed." };
    return { success: true, message: `${provider === "slack" ? "Slack" : "Discord"} test notification sent!` };
  }

  if (provider === "hunter") {
    const apiKey = String(config.apiKey ?? "").trim();
    if (!apiKey) return { success: false, error: "Hunter API key is required." };
    const res = await fetch(`https://api.hunter.io/v2/account?api_key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return { success: false, error: `Hunter rejected API key (${res.status}).` };
    return { success: true, message: "Hunter.io API key verified!" };
  }

  if (provider === "prospeo") {
    const apiKey = String(config.apiKey ?? "").trim();
    if (!apiKey) return { success: false, error: "Prospeo API key is required." };
    const res = await fetch("https://api.prospeo.io/account-information", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-KEY": apiKey },
    });
    if (!res.ok) return { success: false, error: `Prospeo rejected API key (${res.status}).` };
    return { success: true, message: "Prospeo API key verified!" };
  }

  if (provider === "apollo") {
    const apiKey = String(config.apiKey ?? "").trim();
    if (!apiKey) return { success: false, error: "Apollo API key is required." };
    const res = await fetch("https://api.apollo.io/api/v1/auth/health", {
      headers: { "Content-Type": "application/json", "X-Api-Key": apiKey },
    });
    if (!res.ok) return { success: false, error: `Apollo rejected API key (${res.status}).` };
    return { success: true, message: "Apollo.io API key verified!" };
  }

  if (provider === "snov") {
    const clientId = String(config.clientId ?? "").trim();
    const clientSecret = String(config.clientSecret ?? "").trim();
    if (!clientId || !clientSecret) return { success: false, error: "Client ID and Client Secret are required." };
    const res = await fetch("https://api.snov.io/v1/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
    });
    if (!res.ok) return { success: false, error: `Snov.io authentication failed (${res.status}).` };
    return { success: true, message: "Snov.io credentials verified!" };
  }

  return { success: true, message: "Configuration validated." };
}
