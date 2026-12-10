"use server";

import { z } from "zod";
import { geminiJson } from "@/lib/ai/gemini";
import { evaluateInputGuardrail, sanitizeOutputText } from "@/lib/ai/guardrails";

const FaqResponseSchema = z.object({
  answer: z
    .string()
    .describe(
      "A concise, authoritative 2-3 sentence answer explaining Velosig's specific features, architecture, safety rules, or pricing."
    ),
  topic: z
    .string()
    .describe(
      "A concise 1-3 word topic tag, e.g. 'Account Safety', 'Domain Protection', 'Pricing & Quota', 'B2B De-Anonymization', 'Integrations', 'Inbound Replies'."
    ),
});

const VELOSIG_KNOWLEDGE_BASE = `
You are the official Velosig AI Interactive Assistant. Answer prospective and existing customer questions about Velosig accurately, transparently, and concisely.

ABOUT VELOSIG:
- Velosig is an autonomous AI Lead Generation & Intent Discovery Agent built with Next.js 16, React 19, Tailwind CSS v4, and Google Gemini AI.
- What it does: Velosig listens 24/7 on public platforms (Reddit, Hacker News, X / Twitter, GitHub issues, and the open web) to intercept buyers actively discussing problems, asking for recommendations, or expressing dissatisfaction with competitors (e.g. HubSpot, Apollo, ZoomInfo).

CORE CAPABILITIES:
1. Signal Radar Listening: Formulates 8-12 intent-driven search queries based on your business description and monitors social discussions 24/7.
2. Gemini Intent Scoring: Every post is analyzed and scored 0-100 by Google Gemini. Filters out noise and flags buyers with urgent intent, budget authority, and immediate need (threshold typically >= 80).
3. B2B Signal-Stacking & De-Anonymization: Unmasks pseudonymous social handles (e.g. u/growth_dan) to the real person, job title, company name, and verified official business email directly from public profiles and verified domains. Never guesses or invents email addresses.
4. 90/10 Help-First Formula & Anti-Shadowban Guard: Velosig analyzes community rules (e.g., subreddit rules banning self-promotion or external links). Outbound copy is crafted with 90% genuinely helpful advice and 10% soft recommendation, protecting brand reputation and yielding 35%-48% positive reply rates.
5. Public Data & Read-Only Safety Rules: Velosig NEVER auto-posts, auto-comments, or auto-DMs on social media accounts. Velosig only monitors public data and prepares drafts or sends emails via connected email providers. Users never risk having their social accounts shadowbanned.
6. Automated Pipelines & Marketplace: Connects to Telegram, Slack, and Discord for instant real-time alerts (<3 min speed-to-lead). Connects with email dispatchers (Resend, SendGrid) and sequencers (Smartlead, Instantly, HubSpot) for 1-click dispatch or automated sequence triggering.
7. Custom Email Templates & Inbound Reply Tracking: Users can use either Velosig's AI 90/10 generated draft or custom templates using variables like {{first_name}}, {{company}}, {{reason}}. Inbound replies trigger webhooks that instantly update lead status to 'Replied' and send urgent high-priority alerts to Telegram/Slack.

PRICING & PLANS:
- Free Starter: $0 forever. Includes 2 manual searches per day, 5 qualified leads per search, Reddit/HN/X listening, 90/10 AI outreach ghostwriter, and CSV/JSON export. No credit card required.
- Pro Radar: $49/month ($39/month billed annually). Includes 10 searches per day, 24/7 background radar, up to 100 leads per search, Competitor Post Engager Monitoring, Cloud Computer Deep Search, real-time Telegram/Slack/Discord alerts, automated pipelines, inbound reply webhooks, and 1-click CRM sync.
- BYOK AI: Bring your own OpenAI, Google Gemini, Cerebras, Groq, or OpenRouter API key (encrypted with AES-256-GCM) with automatic platform fallback.

GUIDELINES:
- Give direct, crisp answers (2-3 sentences max).
- Be polite, professional, confident, and factual.
- If a question is not about Velosig, politely reframe it in the context of how Velosig helps B2B lead generation and outbound sales.
`;

function fallbackFaqAnswer(question: string): { answer: string; topic: string } {
  const q = question.toLowerCase();
  if (q.includes("price") || q.includes("cost") || q.includes("plan") || q.includes("free") || q.includes("pro")) {
    return {
      answer:
        "Velosig offers a Free plan ($0 forever: 2 searches/day, up to 5 leads/run) and a Pro plan ($39/mo billed yearly or $49/mo monthly: 10 searches/day, up to 100 leads/run, Competitor Engagers, Cloud Computer Deep Search, and 1-click CRM sync). You can request Pro access directly from your dashboard.",
      topic: "Pricing & Plans",
    };
  }
  if (q.includes("email") || q.includes("verify") || q.includes("mx") || q.includes("guess")) {
    return {
      answer:
        "Velosig never guesses email addresses. It extracts public emails from bios, GitHub, and official /team or /contact pages, then runs live MX, disposable-domain, and role-account verification checks before showing them.",
      topic: "Email Verification",
    };
  }
  if (q.includes("safe") || q.includes("spam") || q.includes("ban") || q.includes("auto") || q.includes("dm") || q.includes("reddit")) {
    return {
      answer:
        "Velosig is 100% read-only during discovery and never auto-posts comments or cold DMs. Every 90/10 help-first reply checks subreddit rules and is saved as a draft for your explicit human approval.",
      topic: "Account Safety",
    };
  }
  if (q.includes("byok") || q.includes("key") || q.includes("model") || q.includes("gemini") || q.includes("openai")) {
    return {
      answer:
        "Yes—you can connect your own OpenAI, Google Gemini, Cerebras, Groq, or OpenRouter API keys in Marketplace. Keys are encrypted at rest with AES-256-GCM and automatically fail over to platform models if a provider rate-limits.",
      topic: "BYOK & Models",
    };
  }
  if (q.includes("competitor") || q.includes("engager") || q.includes("monitor")) {
    return {
      answer:
        "Competitor Post Engager Monitoring tracks launches and pricing threads per business workspace, scoring commenters 0–100 and routing high-intent buyers to Slack, Telegram, or your outreach queue.",
      topic: "Competitor Monitor",
    };
  }
  if (q.includes("crm") || q.includes("hubspot") || q.includes("smartlead") || q.includes("instantly") || q.includes("slack") || q.includes("telegram") || q.includes("sync")) {
    return {
      answer:
        "Velosig sends instant Slack, Discord, and Telegram alerts when leads score 80+, and lets you export CSV/JSON or sync qualified leads in 1 click to Smartlead, Instantly, HubSpot, Resend, and SendGrid.",
      topic: "Integrations",
    };
  }
  return {
    answer:
      "Velosig monitors Reddit, X, Hacker News, GitHub, and competitor posts 24/7 to find high-intent buyers, verifies decision-maker emails via /team pages and MX checks, and drafts 90/10 help-first replies for human approval.",
    topic: "Platform Overview",
  };
}

export async function askFaqQuestionAction(question: string): Promise<{
  success: boolean;
  answer?: string;
  topic?: string;
  error?: string;
}> {
  const trimmed = question?.trim();
  if (!trimmed) {
    return { success: false, error: "Please enter a question to ask Velosig." };
  }
  if (trimmed.length > 300) {
    return { success: false, error: "Question is too long (maximum 300 characters)." };
  }

  try {
    const guard = await evaluateInputGuardrail(trimmed);
    if (!guard.allowed) {
      return {
        success: true,
        answer:
          guard.redirectMessage ||
          "I can only answer questions about Velosig's features, pricing, safety, and B2B intent discovery.",
        topic: "Scope Guardrail",
      };
    }

    const result = await geminiJson(
      FaqResponseSchema,
      VELOSIG_KNOWLEDGE_BASE,
      `User question: "${trimmed}"`,
      { maxTokens: 600, preferFast: true }
    );

    if (!result?.answer) {
      return {
        success: true,
        ...fallbackFaqAnswer(trimmed),
      };
    }

    return {
      success: true,
      answer: sanitizeOutputText(result.answer),
      topic: result.topic || "Platform FAQ",
    };
  } catch (err) {
    console.error("[askFaqQuestionAction] Error querying Gemini, using knowledge fallback:", err);
    return {
      success: true,
      ...fallbackFaqAnswer(trimmed),
    };
  }
}
