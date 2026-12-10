import { getDbUser } from "@/lib/businesses";
import { cerebrasConfig, optionalGeminiConfig } from "@/lib/ai/gemini";
import { AI_PROVIDERS, isChatCapableModel, listUserAiConnections } from "@/lib/ai/user-providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type AssistantModelOption = {
  id: string;
  label: string;
  providerLabel: string;
  source: "auto" | "platform" | "byok";
  provider?: string;
  model?: string;
};

export async function GET() {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const options: AssistantModelOption[] = [
    {
      id: "auto",
      label: "Auto (Best available)",
      providerLabel: "Velosig Routing",
      source: "auto",
    },
  ];

  // 1. User's connected BYOK AI keys (never exposes secrets)
  const byokConns = await listUserAiConnections(user.id).catch(() => []);
  for (const conn of byokConns) {
    const def = AI_PROVIDERS[conn.provider];
    // Moderation, speech and embedding models can never drive a chat turn, so they are not offered.
    const models = Array.from(new Set([conn.model, ...def.suggestedModels])).filter(isChatCapableModel);
    for (const model of models) {
      options.push({
        id: `byok:${conn.provider}:${model}`,
        label: model,
        providerLabel: `${def.name} (Your key)`,
        source: "byok",
        provider: conn.provider,
        model,
      });
    }
  }

  // 2. Platform models
  const cCfg = cerebrasConfig();
  if (cCfg) {
    options.push({
      id: `platform:cerebras:${cCfg.assistantModel}`,
      label: cCfg.assistantModel,
      providerLabel: "Platform · Cerebras",
      source: "platform",
      provider: "cerebras",
      model: cCfg.assistantModel,
    });
  }

  const gCfg = optionalGeminiConfig();
  if (gCfg) {
    const geminiModels = Array.from(new Set([gCfg.model, "gemini-3.8-flash", "gemini-3.1-flash-lite"]));
    for (const model of geminiModels) {
      options.push({
        id: `platform:gemini:${model}`,
        label: model,
        providerLabel: "Platform · Google Gemini",
        source: "platform",
        provider: "gemini",
        model,
      });
    }
  }

  return Response.json({ options });
}
