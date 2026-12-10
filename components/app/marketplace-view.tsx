"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Plug,
  Trash2,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { saveIntegrationAction, deleteIntegrationAction, listAiModelsAction, testIntegrationAction } from "@/app/actions/integrations";
import type { Integration } from "@/db/schema";
import {
  TelegramLogo,
  SlackLogo,
  DiscordLogo,
  WhatsAppLogo,
  ResendLogo,
  SendGridLogo,
  SmartleadLogo,
  InstantlyLogo,
  HubSpotLogo,
  OpenAILogo,
  GoogleGeminiLogo,
  CerebrasLogo,
  GroqLogo,
  OpenRouterLogo,
  HunterLogo,
  ProspeoLogo,
  ApolloLogo,
  SnovLogo,
} from "@/components/app/company-logos";

export type PluginDef = {
  provider: string;
  name: string;
  category: "alerts" | "inbox" | "crm" | "social" | "enrichment" | "ai";
  description: string;
  logo: React.ComponentType<{ className?: string }>;
  badge?: string;
  fields: Array<{
    key: string;
    label: string;
    placeholder: string;
    type?: string;
    helpText?: string;
    suggestions?: string[];
    required?: boolean;
  }>;
  connectionSteps: string[];
};

export const MARKETPLACE_PLUGINS: PluginDef[] = [
  {
    provider: "telegram",
    name: "Telegram Bot",
    category: "alerts",
    description: "Receive instant notifications for leads with score ≥ 80 directly in your Telegram chat or group.",
    logo: TelegramLogo,
    badge: "Instant Alerts",
    fields: [
      { key: "botToken", label: "Telegram Bot Token", placeholder: "123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ", helpText: "Get from @BotFather on Telegram" },
      { key: "chatId", label: "Chat ID", placeholder: "-100123456789 or 987654321", helpText: "Send /start to @userinfobot to get your Telegram ID." },
    ],
    connectionSteps: [
      "Open Telegram and message @BotFather.",
      "Send /newbot, give it a name and username ending in 'bot'.",
      "Copy the HTTP API token provided by BotFather into the 'Bot Token' field.",
      "Message @userinfobot and send /start to get your personal or group Chat ID.",
      "Click 'Test Connection' to verify delivery of a test alert.",
    ],
  },
  {
    provider: "whatsapp",
    name: "WhatsApp Alerts",
    category: "alerts",
    description: "Get high-intent lead alerts on WhatsApp via the official WhatsApp Cloud API (approved template message).",
    logo: WhatsAppLogo,
    badge: "Instant Alerts",
    fields: [
      { key: "phoneNumberId", label: "Phone Number ID", placeholder: "123456789012345", helpText: "Meta app -> WhatsApp -> API Setup -> 'Phone number ID'" },
      { key: "accessToken", label: "Permanent Access Token", placeholder: "EAAG...", type: "password", helpText: "System-user token with whatsapp_business_messaging permission" },
      { key: "toNumber", label: "Your WhatsApp Number", placeholder: "+919876543210", helpText: "E.164 format with country code; must have opted in" },
      { key: "templateName", label: "Approved Template Name", placeholder: "lead_alert", helpText: "Template body variables, in order: {{1}} business, {{2}} lead, {{3}} platform, {{4}} score, {{5}} reason" },
      { key: "templateLanguage", label: "Template Language", placeholder: "en_US", helpText: "Language code of the approved template, e.g. en_US or hi" },
    ],
    connectionSteps: [
      "Create a Meta app with the WhatsApp product and a WhatsApp Business Account (WABA).",
      "Add a dedicated phone number in WhatsApp Manager and copy its Phone Number ID.",
      "Create a System User permanent token with the whatsapp_business_messaging permission.",
      "Create a Message Template in WhatsApp Manager and wait for approval. Body variables must be, in order: {{1}} business name, {{2}} lead, {{3}} platform, {{4}} score, {{5}} reason.",
      "Message your business number once from the phone that should receive alerts, to opt in and open the 24-hour window.",
      "Paste the values above and click 'Test Connection'.",
    ],
  },
  {
    provider: "slack",
    name: "Slack Incoming Webhooks",
    category: "alerts",
    description: "Broadcast hot leads into your team's #sales or #growth channel with interactive action buttons.",
    logo: SlackLogo,
    badge: "Team Sync",
    fields: [
      { key: "webhookUrl", label: "Slack Webhook URL", placeholder: "https://hooks.slack.com/services/T00/B00/XXXX", helpText: "Create in Slack App settings -> Incoming Webhooks" },
    ],
    connectionSteps: [
      "Go to api.slack.com/apps and create or select your Slack App.",
      "Click 'Incoming Webhooks' in the sidebar and toggle it ON.",
      "Click 'Add New Webhook to Workspace' and choose your target channel (e.g. #leads or #sales).",
      "Copy the generated Webhook URL and paste it here.",
      "Click 'Test Connection' to receive a rich test card in your Slack channel.",
    ],
  },
  {
    provider: "discord",
    name: "Discord Webhook",
    category: "alerts",
    description: "Post rich color-coded lead alerts into Discord server channels with intent scores.",
    logo: DiscordLogo,
    badge: "Community",
    fields: [
      { key: "webhookUrl", label: "Discord Webhook URL", placeholder: "https://discord.com/api/webhooks/123/XYZ", helpText: "Channel Settings -> Integrations -> Webhooks" },
    ],
    connectionSteps: [
      "Open your Discord Server and click the gear icon on your target channel.",
      "Select 'Integrations' -> 'Webhooks' -> 'New Webhook'.",
      "Name it 'Velosig Alerts' and copy the Webhook URL.",
      "Paste the URL into the field below.",
      "Click 'Test Connection' to see the test embed appear in Discord.",
    ],
  },
  {
    provider: "resend",
    name: "Company Email (Resend)",
    category: "inbox",
    description: "Send personalized 90/10 cold emails from your verified business domain with deliverability tracking.",
    logo: ResendLogo,
    badge: "High Deliverability",
    fields: [
      { key: "apiKey", label: "Resend API Key", placeholder: "re_123456789...", type: "password", helpText: "Create in Resend Dashboard -> API Keys" },
      { key: "fromName", label: "Sender Name", placeholder: "Alex from FinScale" },
      { key: "fromEmail", label: "Sender Email (Verified Domain)", placeholder: "alex@finscale.io", helpText: "Must match a verified sending domain in Resend" },
    ],
    connectionSteps: [
      "Sign in to your Resend account at resend.com.",
      "Go to Domains and verify your company domain (add DKIM and SPF DNS records).",
      "Navigate to API Keys and create a key with 'Full Access' or 'Sending Access'.",
      "Paste your API key and sender email below, then save.",
    ],
  },
  {
    provider: "sendgrid",
    name: "Twilio SendGrid",
    category: "inbox",
    description: "High-volume transactional and cold outreach sending through Twilio SendGrid mail relay.",
    logo: SendGridLogo,
    badge: "Enterprise Email",
    fields: [
      { key: "apiKey", label: "SendGrid API Key", placeholder: "SG.123456...", type: "password", helpText: "Create in SendGrid Settings -> API Keys" },
      { key: "fromName", label: "Sender Name", placeholder: "Growth Team" },
      { key: "fromEmail", label: "Verified Sender Email", placeholder: "team@yourdomain.com" },
    ],
    connectionSteps: [
      "Sign in to app.sendgrid.com.",
      "Navigate to Settings -> API Keys -> Create API Key with 'Mail Send' permissions.",
      "Ensure your Sender Identity or Domain Authentication is verified in SendGrid.",
      "Paste the API key and verified from email below.",
    ],
  },
  {
    provider: "smartlead",
    name: "Smartlead.ai",
    category: "crm",
    description: "Automatically push qualified leads into your Smartlead cold email sequences with personalized snippets.",
    logo: SmartleadLogo,
    badge: "Sequencer",
    fields: [
      { key: "apiKey", label: "Smartlead API Key", placeholder: "sl_api_key_...", type: "password", helpText: "Find in Smartlead Profile Settings -> API Keys" },
      { key: "campaignId", label: "Default Campaign ID", placeholder: "12345", helpText: "ID from your campaign URL" },
    ],
    connectionSteps: [
      "Log in to your Smartlead.ai dashboard.",
      "Go to Settings -> Profile Settings -> API Key and copy your key.",
      "Create or open an outreach campaign and copy the Campaign ID from the URL.",
      "Save the credentials to enable 1-click sync from discovered leads.",
    ],
  },
  {
    provider: "instantly",
    name: "Instantly.ai",
    category: "crm",
    description: "Sync discovered prospects directly to Instantly campaigns with verified email addresses.",
    logo: InstantlyLogo,
    badge: "CRM",
    fields: [
      { key: "apiKey", label: "Instantly API Key", placeholder: "instantly_api_key...", type: "password", helpText: "Find in Instantly Settings -> Integrations -> API Key" },
      { key: "campaignId", label: "Default Campaign ID", placeholder: "67890", helpText: "ID from your campaign URL" },
    ],
    connectionSteps: [
      "Sign in to app.instantly.ai.",
      "Go to Settings -> Integrations -> API Keys and click 'Generate Key'.",
      "Copy your Campaign ID from your target Instantly cold email campaign.",
      "Paste both values below to enable automated pipeline syncing.",
    ],
  },
  {
    provider: "hubspot",
    name: "HubSpot CRM",
    category: "crm",
    description: "Push newly de-anonymized B2B buyer leads directly into HubSpot contacts and deals.",
    logo: HubSpotLogo,
    badge: "Enterprise CRM",
    fields: [
      { key: "apiKey", label: "HubSpot Private App Token", placeholder: "pat-na1-...", type: "password", helpText: "Settings -> Integrations -> Private Apps" },
    ],
    connectionSteps: [
      "In your HubSpot portal, navigate to Settings -> Integrations -> Private Apps.",
      "Click 'Create a private app' and name it 'Velosig Integration'.",
      "Under Scopes, grant 'crm.objects.contacts.write' and 'crm.objects.deals.write'.",
      "Click 'Create app', copy the Private App Access Token, and paste it below.",
    ],
  },
  {
    provider: "hunter",
    name: "Hunter.io (BYOK)",
    category: "enrichment",
    description: "Find & verify work emails by domain and name using your own Hunter API key (50 free credits/month).",
    logo: HunterLogo,
    badge: "BYOK · 50 Free/mo",
    fields: [
      { key: "apiKey", label: "Hunter API Key", placeholder: "Your Hunter.io API key", type: "password", helpText: "Found in Hunter -> API -> API Keys" },
    ],
    connectionSteps: [
      "Create a free account at hunter.io (no credit card required).",
      "Open API -> API Keys in your Hunter dashboard.",
      "Copy your API key and paste it below, then click Test Connection.",
    ],
  },
  {
    provider: "prospeo",
    name: "Prospeo (BYOK)",
    category: "enrichment",
    description: "Convert LinkedIn profiles & domains into verified B2B emails (~75 free credits on signup).",
    logo: ProspeoLogo,
    badge: "BYOK · LinkedIn",
    fields: [
      { key: "apiKey", label: "Prospeo API Key", placeholder: "Your Prospeo API key", type: "password", helpText: "Found in Prospeo -> API" },
    ],
    connectionSteps: [
      "Sign up at prospeo.io for free (~75 email credits included).",
      "Navigate to the API tab and copy your X-KEY / API key.",
      "Paste it below to prioritize LinkedIn-to-email enrichment.",
    ],
  },
  {
    provider: "apollo",
    name: "Apollo.io (BYOK)",
    category: "enrichment",
    description: "Match B2B decision-makers across 270M+ contacts using your Apollo key (~75 free credits/month).",
    logo: ApolloLogo,
    badge: "BYOK · 270M+ DB",
    fields: [
      { key: "apiKey", label: "Apollo API Key", placeholder: "Your Apollo.io API key", type: "password", helpText: "Settings -> Integrations -> API -> API Keys" },
    ],
    connectionSteps: [
      "Sign in to app.apollo.io (free tier includes ~900 credits/year).",
      "Go to Settings -> Integrations -> API and generate an API key.",
      "Paste it below to enable Apollo People Match in your enrichment waterfall.",
    ],
  },
  {
    provider: "snov",
    name: "Snov.io (BYOK)",
    category: "enrichment",
    description: "Look up verified work emails by name and domain (50 free credits every 30 days).",
    logo: SnovLogo,
    badge: "BYOK · 50 Free/mo",
    fields: [
      { key: "clientId", label: "API User ID (Client ID)", placeholder: "Your Snov.io Client ID", helpText: "Account -> API -> API User ID" },
      { key: "clientSecret", label: "API Secret (Client Secret)", placeholder: "Your Snov.io Client Secret", type: "password", helpText: "Account -> API -> API Secret" },
    ],
    connectionSteps: [
      "Create a free account at snov.io (50 recurring monthly credits).",
      "Open Account -> API to copy your Client ID and Client Secret.",
      "Paste both below and click Test Connection.",
    ],
  },
  ...[
    {
      provider: "openai",
      name: "OpenAI Models",
      logo: OpenAILogo,
      description: "Use your OpenAI API key for the assistant and lead-generation agent.",
      keyUrl: "https://platform.openai.com/api-keys",
      models: ["gpt-4.1", "gpt-4.1-mini", "o4-mini"],
    },
    {
      provider: "google",
      name: "Google Gemini Models",
      logo: GoogleGeminiLogo,
      description: "Use your Gemini API key and choose the model that best fits your workflow.",
      keyUrl: "https://aistudio.google.com/apikey",
      models: ["gemini-3.1-flash-lite", "gemini-3.8-flash"],
    },
    {
      provider: "cerebras",
      name: "Cerebras Models",
      logo: CerebrasLogo,
      description: "Bring your Cerebras key for fast assistant and structured lead-agent calls.",
      keyUrl: "https://cloud.cerebras.ai/",
      models: ["qwen-3.8-27b", "gpt-oss-120b"],
    },
    {
      provider: "groq",
      name: "Groq Models",
      logo: GroqLogo,
      description: "Run the assistant and lead agent through Groq's OpenAI-compatible API.",
      keyUrl: "https://console.groq.com/keys",
      // Chat + tool-calling models only. Groq's catalog also contains moderation ("safeguard",
      // "prompt-guard"), speech and embedding models that can never answer a chat turn.
      models: ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "qwen/qwen3.8-27b"],
    },
    {
      provider: "openrouter",
      name: "OpenRouter Models",
      logo: OpenRouterLogo,
      description: "Choose from OpenRouter's catalog of supported models with one API key.",
      keyUrl: "https://openrouter.ai/settings/keys",
      models: ["openai/gpt-4.1", "anthropic/claude-sonnet-4.5", "google/gemini-3.8-flash"],
    },
  ].map((provider) => ({
    provider: provider.provider,
    name: `${provider.name} (BYOK)`,
    category: "ai" as const,
    description: provider.description,
    logo: provider.logo,
    badge: "Your key · your model",
    fields: [
      { key: "apiKey", label: "API Key", placeholder: "Paste your provider API key", type: "password", required: true, helpText: "The key is encrypted before it is saved and is never shown again." },
      { key: "model", label: "Model ID", placeholder: "Choose a model below or enter its exact ID", required: true, suggestions: provider.models, helpText: "Pick a chat model with tool calling — moderation, speech and embedding models cannot answer. The assistant needs a model with at least an 8K context window." },
    ],
    connectionSteps: [
      `Create or copy an API key from ${provider.name} settings: ${provider.keyUrl}`,
      "Paste the key and select or enter the model ID enabled for that account.",
      "Click Load Models to fetch the account's chat models, then Test Connection.",
      "Save the connection. It will be used first for chat and lead generation; Scout falls back to platform models if it is unavailable.",
    ],
  })),
];

export function MarketplaceView({
  initialIntegrations,
}: {
  initialIntegrations: Integration[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<string>("all");
  const [activePlugin, setActivePlugin] = useState<PluginDef | null>(null);
  const [expandedGuide, setExpandedGuide] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const connectedMap = new Map<string, Integration>(
    initialIntegrations.map((i) => [i.provider, i])
  );

  const filteredPlugins = MARKETPLACE_PLUGINS.filter((p) => {
    if (filter === "all") return true;
    return p.category === filter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Integrations Marketplace</h2>
          <p className="text-xs text-muted-foreground">
            Connect a model with your own API key, then plug it into Scout&apos;s assistant and lead agent.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-full border border-border bg-secondary/30 p-1 text-xs">
          {[
            { id: "all", label: "All Plugins" },
            { id: "ai", label: "AI Models (BYOK)" },
            { id: "enrichment", label: "Email Enrichment (BYOK)" },
            { id: "alerts", label: "Alerts" },
            { id: "inbox", label: "Company Inboxes" },
            { id: "crm", label: "CRMs & Outreach" },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(cat.id)}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                filter === cat.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredPlugins.map((plugin) => {
          const connected = connectedMap.get(plugin.provider);
          const isActive = !!connected?.enabled;
          const LogoComponent = plugin.logo;
          const isGuideOpen = expandedGuide === plugin.provider;

          return (
            <div
              key={plugin.provider}
              className="app-panel flex flex-col justify-between p-5 transition-colors hover:border-primary/40"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex size-11 items-center justify-center rounded-xl border bg-background shadow-xs">
                    <LogoComponent className="size-6" />
                  </div>
                  {isActive ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-500">
                      <CheckCircle2 className="size-3" /> Active
                    </span>
                  ) : connected ? (
                    <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Saved · inactive</span>
                  ) : (
                    plugin.badge && (
                      <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {plugin.badge}
                      </span>
                    )
                  )}
                </div>

                <div>
                  <h3 className="font-medium tracking-[-0.01em] text-foreground">{plugin.name}</h3>
                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{plugin.description}</p>
                </div>

                {/* Collapsible How-To Guide */}
                <div className="rounded-lg border bg-secondary/20 p-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedGuide(isGuideOpen ? null : plugin.provider)}
                    className="flex w-full items-center justify-between font-medium text-muted-foreground hover:text-foreground"
                  >
                    <span className="flex items-center gap-1">
                      <HelpCircle className="size-3.5 text-primary" />
                      How to connect
                    </span>
                    {isGuideOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                  </button>

                  {isGuideOpen && (
                    <ol className="mt-2 space-y-1.5 border-t border-border/50 pt-2 pl-4 list-decimal text-[11px] text-muted-foreground">
                      {plugin.connectionSteps.map((step, idx) => (
                        <li key={idx} className="leading-snug">{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>

              <div className="mt-5 border-t pt-3">
                <button
                  type="button"
                  onClick={() => setActivePlugin(plugin)}
                  className={`w-full rounded-md py-2 text-xs font-medium transition-colors ${
                    isActive
                      ? "border border-border bg-background hover:bg-secondary text-foreground"
                      : "bg-primary text-primary-foreground hover:bg-primary/90"
                  }`}
                >
                  {isActive ? "Manage Connection" : connected ? "Enable Connection" : "Connect Plugin"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-dashed p-6 text-center">
        <Plug className="mx-auto size-8 text-muted-foreground/60" />
        <h4 className="mt-2 text-sm font-medium">Looking for custom webhook or API integrations?</h4>
        <p className="mt-1 text-xs text-muted-foreground">
          You can also route real-time leads into Zapier, Make, or custom webhooks via the Alerts page.
        </p>
      </div>

      {activePlugin && (
        <PluginModal
          plugin={activePlugin}
          existing={connectedMap.get(activePlugin.provider)}
          onClose={() => setActivePlugin(null)}
          onSaved={() => {
            setActivePlugin(null);
            startTransition(() => router.refresh());
          }}
        />
      )}
    </div>
  );
}

function PluginModal({
  plugin,
  existing,
  onClose,
  onSaved,
}: {
  plugin: PluginDef;
  existing?: Integration;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [formData, setFormData] = useState<Record<string, string>>(() => {
    const config = (existing?.config as Record<string, string>) || {};
    const init: Record<string, string> = {};
    for (const f of plugin.fields) {
      init[f.key] = config[f.key] || "";
    }
    return init;
  });

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelOptions, setModelOptions] = useState<string[]>(plugin.fields.find((f) => f.key === "model")?.suggestions ?? []);
  const [modelDetails, setModelDetails] = useState<Record<string, { id: string; contextWindow?: number }>>({});
  const [showInstructions, setShowInstructions] = useState(true);

  const LogoComponent = plugin.logo;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await saveIntegrationAction({
        id: existing?.id,
        provider: plugin.provider,
        category: plugin.category,
        enabled: true,
        config: formData,
      });

      if (!res.success) {
        toast.add({ type: "error", title: res.error || "Failed to save integration" });
        setSaving(false);
        return;
      }

      if (res.warning) {
        toast.add({ type: "warning", title: res.warning });
      } else {
        toast.add({ type: "success", title: `${plugin.name} connected successfully!` });
      }
      onSaved();
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await testIntegrationAction(plugin.provider, formData);
      if (res.success) {
        toast.add({ type: "success", title: res.message || "Test verified!" });
      } else {
        toast.add({ type: "error", title: res.error || "Test failed" });
      }
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    } finally {
      setTesting(false);
    }
  };

  const handleLoadModels = async () => {
    setLoadingModels(true);
    try {
      const result = await listAiModelsAction(plugin.provider, formData.apiKey || "");
      if (!result.success || !result.models?.length) {
        toast.add({ type: "error", title: result.error || "Could not load models" });
        return;
      }
      setModelOptions(result.models);
      setModelDetails(Object.fromEntries((result.details ?? []).map((d) => [d.id, d])));
      if (!result.models.includes(formData.model)) setFormData((previous) => ({ ...previous, model: result.models![0] }));
      toast.add({ type: "success", title: `Loaded ${result.models.length} model IDs` });
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    } finally {
      setLoadingModels(false);
    }
  };

  const handleDelete = async () => {
    if (!existing) return;
    setSaving(true);
    try {
      const res = await deleteIntegrationAction(existing.id);
      if (res.success) {
        toast.add({ type: "success", title: `${plugin.name} disconnected` });
        onSaved();
      } else {
        toast.add({ type: "error", title: res.error || "Failed to disconnect" });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg border bg-background shadow-xs">
              <LogoComponent className="size-6" />
            </div>
            <div>
              <DialogTitle className="text-base">
                {existing ? `Manage ${plugin.name}` : `Connect ${plugin.name}`}
              </DialogTitle>
              <DialogDescription className="text-xs">{plugin.description}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Collapsible Setup Instructions */}
        <div className="rounded-lg border bg-secondary/30 p-3 text-xs">
          <button
            type="button"
            onClick={() => setShowInstructions(!showInstructions)}
            className="flex w-full items-center justify-between font-medium text-foreground"
          >
            <span className="flex items-center gap-1.5">
              <HelpCircle className="size-4 text-primary" />
              Connection Instructions
            </span>
            {showInstructions ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
          {showInstructions && (
            <ol className="mt-2 space-y-1.5 border-t border-border/50 pt-2 pl-4 list-decimal text-[11px] text-muted-foreground">
              {plugin.connectionSteps.map((step, idx) => (
                <li key={idx} className="leading-snug">{step}</li>
              ))}
            </ol>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4 pt-1">
          {plugin.fields.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">{f.label}</label>
              <input
                type={f.type || "text"}
                required={existing && /key|secret|token|password/i.test(f.key) ? false : f.required ?? true}
                list={f.suggestions ? `models-${plugin.provider}` : undefined}
                value={formData[f.key] || ""}
                onChange={(e) => setFormData({ ...formData, [f.key]: e.target.value })}
                placeholder={existing && /key|secret|token|password/i.test(f.key) ? "Saved securely — leave blank to keep current" : f.placeholder}
                className="w-full rounded-md border bg-background px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-primary"
              />
              {f.suggestions && (
                <datalist id={`models-${plugin.provider}`}>
                  {modelOptions.map((model) => (
                    <option key={model} value={model}>
                      {modelDetails[model]?.contextWindow ? `${modelDetails[model].contextWindow.toLocaleString()} token context` : model}
                    </option>
                  ))}
                </datalist>
              )}
              {f.helpText && <p className="text-[11px] text-muted-foreground">{f.helpText}</p>}
              {f.key === "model" && plugin.category === "ai" && (
                <button type="button" onClick={handleLoadModels} disabled={loadingModels || saving} className="text-[11px] font-medium text-primary hover:underline disabled:opacity-50">
                  {loadingModels ? "Loading available models…" : "Load available models"}
                </button>
              )}
            </div>
          ))}

          <div className="flex items-center justify-between border-t pt-4">
            {existing ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="flex items-center gap-1 text-xs text-destructive hover:underline"
              >
                <Trash2 className="size-3.5" /> Disconnect
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || saving}
                className="rounded-md border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
              >
                {testing ? "Testing…" : "Test Connection"}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                {saving ? "Saving…" : "Save Plugin"}
              </button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
