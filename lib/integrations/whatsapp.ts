import "server-only";

/**
 * WhatsApp Business Cloud API connector (official Meta Graph API).
 *
 * Velosig uses WhatsApp for owner/team *alerting* only. Business-initiated
 * messages MUST use a Meta-approved template; free-form text is only allowed
 * inside the 24-hour customer-service window after the recipient messages you.
 *
 * Docs: https://developers.facebook.com/docs/whatsapp/cloud-api
 */

export type WhatsAppConfig = {
  phoneNumberId?: string;
  accessToken?: string;
  toNumber?: string;
  templateName?: string;
  templateLanguage?: string;
};

export type WhatsAppLead = {
  personName?: string | null;
  username?: string | null;
  platform: string;
  score: number;
  reason?: string | null;
  postExcerpt?: string | null;
};

export type WhatsAppSendResult =
  | { ok: true; messageId?: string }
  | { ok: false; error: string };

function apiVersion(): string {
  return (process.env.WHATSAPP_API_VERSION || "v21.0").replace(/^\/+|\/+$/g, "");
}

/** Keeps a leading "+" and the digits; WhatsApp requires E.164 (no spaces/separators). */
export function normalizePhone(raw: string): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  return `${hasPlus ? "+" : ""}${digits}`;
}

export function isWhatsAppConfigured(cfg?: WhatsAppConfig | null): cfg is Required<WhatsAppConfig> {
  return Boolean(cfg?.phoneNumberId?.trim() && cfg?.accessToken?.trim() && cfg?.toNumber?.trim());
}

async function postMessage(cfg: WhatsAppConfig, payload: Record<string, unknown>): Promise<WhatsAppSendResult> {
  const phoneNumberId = cfg.phoneNumberId?.trim();
  const accessToken = cfg.accessToken?.trim();
  if (!phoneNumberId || !accessToken) {
    return { ok: false, error: "Phone Number ID and Access Token are required." };
  }

  try {
    const res = await fetch(`https://graph.facebook.com/${apiVersion()}/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
      signal: AbortSignal.timeout(20_000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      return { ok: false, error: data?.error?.message || `WhatsApp API HTTP ${res.status}` };
    }
    return { ok: true, messageId: data?.messages?.[0]?.id };
  } catch (err) {
    return { ok: false, error: (err as Error).message || "WhatsApp request failed." };
  }
}

/**
 * Business-initiated alert. Requires an approved template.
 * Body variables are sent in this fixed order:
 *   {{1}} business name, {{2}} lead, {{3}} platform, {{4}} score, {{5}} reason.
 */
export async function sendWhatsAppTemplate(cfg: WhatsAppConfig, params: string[] = []): Promise<WhatsAppSendResult> {
  if (!cfg.toNumber?.trim()) return { ok: false, error: "Recipient WhatsApp number is required." };
  if (!cfg.templateName?.trim()) return { ok: false, error: "Approved template name is required." };

  const components = params.length
    ? [{ type: "body", parameters: params.map((p) => ({ type: "text", text: String(p ?? "").slice(0, 1024) })) }]
    : undefined;

  return postMessage(cfg, {
    to: normalizePhone(cfg.toNumber),
    type: "template",
    template: {
      name: cfg.templateName.trim(),
      language: { code: cfg.templateLanguage?.trim() || "en_US" },
      ...(components ? { components } : {}),
    },
  });
}

/** Free-form message — only valid inside the 24-hour customer-service window. */
export async function sendWhatsAppText(cfg: WhatsAppConfig, text: string): Promise<WhatsAppSendResult> {
  if (!cfg.toNumber?.trim()) return { ok: false, error: "Recipient WhatsApp number is required." };
  return postMessage(cfg, {
    to: normalizePhone(cfg.toNumber),
    type: "text",
    text: { body: text.slice(0, 4096), preview_url: false },
  });
}

export function buildWhatsAppAlertParams(lead: WhatsAppLead, businessName: string): string[] {
  const who = lead.personName
    ? lead.personName
    : lead.username
      ? `@${lead.username.replace(/^@/, "")}`
      : "Prospective buyer";
  const reason = (lead.reason || lead.postExcerpt || "High buying intent detected").replace(/\s+/g, " ").trim();
  return [businessName, who, lead.platform.toUpperCase(), String(lead.score), reason.slice(0, 300)];
}

export function testWhatsAppConnection(cfg: WhatsAppConfig): Promise<WhatsAppSendResult> {
  const sample: WhatsAppLead = {
    personName: "Jordan Vance",
    username: "jvance_growth",
    platform: "reddit",
    score: 92,
    reason: "Asked for an autonomous intent-monitoring tool on r/SaaS.",
  };
  return sendWhatsAppTemplate(cfg, buildWhatsAppAlertParams(sample, "Acme Analytics"));
}