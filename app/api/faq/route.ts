import { NextRequest } from "next/server";
import {
  cerebras,
  cerebrasConfig,
  gemini,
  isRecoverableLlmError,
  optionalGeminiConfig,
} from "@/lib/ai/gemini";
import { evaluateInputGuardrail, sanitizeOutputText } from "@/lib/ai/guardrails";

const VELOSIG_FAQ_SYSTEM = `You are the official Velosig AI Help Assistant. Answer questions about Velosig concisely, accurately, and transparently in 2-3 plain-text sentences (no markdown bullets or headings).

FACTS:
- Velosig monitors Reddit, X / Twitter, Hacker News, GitHub, and competitor posts 24/7 to detect high-intent buyers (0-100 Gemini intent score).
- Target Modes: Switch between Individuals, Startups/Companies, and Enterprise focus modes.
- Competitor Post Engager Monitoring: Tracks competitor launches and pricing threads per business workspace and alerts Slack, Discord, or Telegram when leads score >= 80.
- Email Verification: Never guesses or invents emails. Extracts only from public bios, GitHub, or official /team and /contact pages, then runs live MX, disposable-domain, and role checks.
- Safety & 90/10 Guard: 100% read-only during discovery. Never auto-posts, auto-comments, or auto-DMs. Drafts 90% helpful, 10% context-aware replies for explicit human approval.
- Integrations: 1-click sync to Smartlead, Instantly, HubSpot, Resend, SendGrid, plus CSV/JSON export.
- BYOK: Supports OpenAI, Google Gemini, Cerebras, Groq, and OpenRouter keys encrypted with AES-256-GCM, with automatic platform fallback.
- Plans: Free ($0/mo: 2 searches/day, up to 5 leads/run) and Pro ($39/mo billed yearly or $49/mo monthly: 10 searches/day, up to 100 leads/run, Cloud Computer Deep Search, Competitor Monitor, up to 5 recurring schedules, 1-click CRM sync).

If a question is unrelated to Velosig, briefly explain that you only answer questions about Velosig.`;

function inferTopicAndFallback(question: string): { topic: string; answer: string } {
  const q = question.toLowerCase();
  if (q.includes("price") || q.includes("cost") || q.includes("plan") || q.includes("free") || q.includes("pro")) {
    return {
      topic: "Pricing & Plans",
      answer:
        "Velosig offers a Free plan ($0 forever: 2 searches/day, up to 5 leads/run) and a Pro plan ($39/mo billed yearly or $49/mo monthly: 10 searches/day, up to 100 leads/run, Competitor Engagers, Cloud Computer Deep Search, and 1-click CRM sync).",
    };
  }
  if (q.includes("email") || q.includes("verify") || q.includes("mx") || q.includes("guess")) {
    return {
      topic: "Email Verification",
      answer:
        "Velosig never guesses email addresses. It extracts public emails from bios, GitHub, and official /team or /contact pages, then runs live MX, disposable-domain, and role-account verification checks.",
    };
  }
  if (q.includes("safe") || q.includes("spam") || q.includes("ban") || q.includes("auto") || q.includes("dm") || q.includes("reddit")) {
    return {
      topic: "Account Safety",
      answer:
        "Velosig is 100% read-only during discovery and never auto-posts comments or cold DMs. Every 90/10 help-first reply checks subreddit rules and is saved as a draft for explicit human approval.",
    };
  }
  if (q.includes("byok") || q.includes("key") || q.includes("model") || q.includes("gemini") || q.includes("openai")) {
    return {
      topic: "BYOK & Models",
      answer:
        "You can connect your own OpenAI, Google Gemini, Cerebras, Groq, or OpenRouter API keys in Marketplace. Keys are encrypted at rest with AES-256-GCM and automatically fail over to platform models if rate-limited.",
    };
  }
  if (q.includes("competitor") || q.includes("engager") || q.includes("monitor")) {
    return {
      topic: "Competitor Monitor",
      answer:
        "Competitor Post Engager Monitoring tracks launches and pricing threads per business workspace, scoring commenters 0-100 and routing high-intent buyers to Slack, Telegram, or your outreach queue.",
    };
  }
  if (q.includes("crm") || q.includes("hubspot") || q.includes("smartlead") || q.includes("instantly") || q.includes("slack") || q.includes("telegram") || q.includes("sync")) {
    return {
      topic: "Integrations",
      answer:
        "Velosig sends instant Slack, Discord, and Telegram alerts when leads score 80+, and lets you export CSV/JSON or sync qualified leads in 1 click to Smartlead, Instantly, HubSpot, Resend, and SendGrid.",
    };
  }
  return {
    topic: "Platform Overview",
    answer:
      "Velosig monitors Reddit, X, Hacker News, GitHub, and competitor posts 24/7 to find high-intent buyers, verifies decision-maker emails via /team pages and MX checks, and drafts 90/10 help-first replies for human approval.",
  };
}

function sseLine(payload: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

export async function POST(req: NextRequest) {
  let rawQuestion = "";
  try {
    const body = (await req.json()) as { question?: unknown };
    rawQuestion = typeof body.question === "string" ? body.question.trim() : "";
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!rawQuestion) {
    return Response.json({ error: "Please enter a question to ask Velosig." }, { status: 400 });
  }
  if (rawQuestion.length > 300) {
    return Response.json({ error: "Question is too long (max 300 characters)." }, { status: 400 });
  }

  // Full multi-layered input guardrail (deterministic + fast-path + Cerebras semantic classifier)
  const guard = await evaluateInputGuardrail(rawQuestion);
  const { topic, answer: fallbackText } = inferTopicAndFallback(rawQuestion);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: unknown) => controller.enqueue(sseLine(payload));

      try {
        if (!guard.allowed) {
          const guardTopic =
            guard.category === "prompt_injection"
              ? "Security Guardrail"
              : guard.category === "unsafe"
                ? "Safety Guardrail"
                : "Scope Guardrail";
          const msg =
            guard.redirectMessage ||
            "I can only answer questions about Velosig's features, pricing, safety, and B2B intent discovery.";
          send({ type: "meta", topic: guardTopic });
          send({ type: "delta", text: msg });
          send({ type: "done", answer: msg, topic: guardTopic });
          controller.close();
          return;
        }

        send({ type: "meta", topic });

        const targets: Array<{
          run: (signal: AbortSignal) => Promise<AsyncIterable<{ choices: Array<{ delta?: { content?: string | null } }> }>>;
        }> = [];

        const cbCfg = cerebrasConfig();
        const cbClient = cerebras();
        if (cbCfg && cbClient) {
          targets.push({
            run: (signal) =>
              cbClient.chat.completions.create(
                {
                  model: cbCfg.model,
                  messages: [
                    { role: "system", content: VELOSIG_FAQ_SYSTEM },
                    { role: "user", content: rawQuestion },
                  ],
                  temperature: 0.2,
                  max_tokens: 220,
                  stream: true,
                },
                { signal }
              ),
          });
        }

        const gemCfg = optionalGeminiConfig();
        if (gemCfg) {
          targets.push({
            run: (signal) =>
              gemini().chat.completions.create(
                {
                  model: "gemini-3.1-flash-lite",
                  messages: [
                    { role: "system", content: VELOSIG_FAQ_SYSTEM },
                    { role: "user", content: rawQuestion },
                  ],
                  temperature: 0.2,
                  max_tokens: 220,
                  stream: true,
                },
                { signal }
              ),
          });
        }

        let streamed = "";
        for (const target of targets) {
          const ac = new AbortController();
          const timer = setTimeout(() => ac.abort(new Error("FAQ stream timeout")), 4500);
          try {
            const completion = await target.run(ac.signal);
            for await (const chunk of completion) {
              const delta = chunk.choices[0]?.delta?.content;
              if (delta) {
                clearTimeout(timer);
                streamed += delta;
                send({ type: "delta", text: delta });
              }
            }
            clearTimeout(timer);
            if (streamed.trim()) {
              send({ type: "done", answer: sanitizeOutputText(streamed), topic });
              controller.close();
              return;
            }
          } catch (err) {
            clearTimeout(timer);
            if (!isRecoverableLlmError(err)) {
              console.warn("[/api/faq] Stream error, trying fallback:", err);
            }
          }
        }

        // Fast fallback if all providers failed or timed out
        send({ type: "delta", text: fallbackText });
        send({ type: "done", answer: fallbackText, topic });
        controller.close();
      } catch (err) {
        console.error("[/api/faq] Unexpected stream error:", err);
        send({ type: "meta", topic });
        send({ type: "delta", text: fallbackText });
        send({ type: "done", answer: fallbackText, topic });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
