/**
 * Offline regression test for the assistant's provider failover.
 *
 * Reproduces the failure that left the assistant silent for a user running their own Groq key:
 *
 *   1. the selected model was a moderation model (`openai/gpt-oss-safeguard-20b`) that answers with
 *      an empty message — the assistant rendered nothing at all;
 *   2. that model's token-per-minute budget (2 000) is smaller than the assistant's prompt, so the
 *      provider answered HTTP 413 `rate_limit_exceeded` — and 413 was not classified as a
 *      recoverable error, so the turn was never handed over to the platform models behind it.
 *
 * Both are checked here against the real production code paths:
 *   - `isRecoverableLlmError` from lib/ai/gemini.ts
 *   - `attemptProvider` / `isUsableReply` from lib/ai/assistant/provider-loop.ts
 *
 * Run with: node --conditions=react-server scripts/test-assistant-byok.ts
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import OpenAI from "openai";

type Behavior = "ok" | "empty" | "413" | "429" | "401";

type MockState = { behavior: Behavior; calls: string[] };

function startMock(state: MockState): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      let model = "unknown";
      let wantsStream = false;
      try {
        const parsed = JSON.parse(raw) as { model?: string; stream?: boolean };
        model = parsed.model ?? model;
        wantsStream = parsed.stream === true;
      } catch {}
      state.calls.push(model);

      /** The assistant always streams; answer with SSE chunks when it does. */
      const sendCompletion = (message: Record<string, unknown>) => {
        if (!wantsStream) {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              id: "chatcmpl-mock",
              object: "chat.completion",
              created: 1,
              model,
              choices: [{ index: 0, message, finish_reason: "stop" }],
              usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
            })
          );
          return;
        }
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
        const chunk = (delta: Record<string, unknown>) =>
          `data: ${JSON.stringify({
            id: "chatcmpl-mock",
            object: "chat.completion.chunk",
            created: 1,
            model,
            choices: [{ index: 0, delta, finish_reason: null }],
          })}\n\n`;
        res.write(chunk(message));
        res.write(
          `data: ${JSON.stringify({
            id: "chatcmpl-mock",
            object: "chat.completion.chunk",
            created: 1,
            model,
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          })}\n\n`
        );
        res.write("data: [DONE]\n\n");
        res.end();
      };

      if (state.behavior === "413") {
        res.writeHead(413, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            error: {
              message:
                "Request too large for model `openai/gpt-oss-safeguard-20b` in organization `org_test` service tier `on_demand` on tokens per minute (TPM): Limit 2000, Requested 4090, please reduce your message size and try again.",
              type: "rate_limit_exceeded",
              code: "rate_limit_exceeded",
            },
          })
        );
        return;
      }
      if (state.behavior === "429") {
        res.writeHead(429, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { message: "Rate limit reached", type: "rate_limit_exceeded" } }));
        return;
      }
      if (state.behavior === "401") {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { message: "Invalid API Key", type: "invalid_request_error" } }));
        return;
      }
      if (state.behavior === "empty") {
        // A moderation/guard model: the answer lives in `reasoning`, `content` stays empty.
        sendCompletion({ role: "assistant", content: "", reasoning: "policy check" });
        return;
      }
      sendCompletion({ role: "assistant", content: "Here are your top leads." });
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}/v1`,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "✅ PASS" : "❌ FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}

async function main() {
  const byokState: MockState = { behavior: "ok", calls: [] };
  const platformState: MockState = { behavior: "ok", calls: [] };
  const byok = await startMock(byokState);
  const platform = await startMock(platformState);

  // Loaded through file URLs: Node's native TypeScript stripping cannot resolve path aliases, and
  // an explicit .ts extension is what tsc rejects in imports.
  const geminiModule = (await import(new URL("../lib/ai/gemini.ts", import.meta.url).href)) as typeof import("../lib/ai/gemini");
  const loopModule = (await import(new URL("../lib/ai/assistant/provider-loop.ts", import.meta.url).href)) as typeof import("../lib/ai/assistant/provider-loop");

  const { isRecoverableLlmError } = geminiModule;
  const { attemptProvider, isUsableReply, neutralizeToolTurn } = loopModule;

  const byokClient = new OpenAI({ apiKey: "user-key", baseURL: byok.url, timeout: 5_000, maxRetries: 0 });
  const platformClient = new OpenAI({ apiKey: "platform-key", baseURL: platform.url, timeout: 5_000, maxRetries: 0 });
  const convo = [{ role: "user" as const, content: "show me my top leads" }];
  const tools = [
    {
      type: "function" as const,
      function: {
        name: "list_leads",
        description: "List leads",
        parameters: { type: "object" as const, properties: { limit: { type: "number" } } },
      },
    },
  ];

  const byokTarget = { client: byokClient, model: "byok-model", temperature: 0.2, isGeminiModel: false, label: "byok:groq" };
  const platformTarget = { client: platformClient, model: "platform-model", temperature: 0.2, isGeminiModel: false, label: "platform" };

  /* 1. The exact error from Groq must be classified as recoverable, or the turn never fails over. */
  const tooLarge = Object.assign(new Error("413 Request too large for model `openai/gpt-oss-safeguard-20b` … TPM: Limit 2000, Requested 4090"), {
    status: 413,
  });
  check("HTTP 413 (request too large) is recoverable", isRecoverableLlmError(tooLarge));
  const groqTooLarge = Object.assign(new Error("Request too large … rate_limit_exceeded"), { status: 413 });
  check("HTTP 413 with rate_limit_exceeded is recoverable", isRecoverableLlmError(groqTooLarge));
  check(
    "a 'tokens per minute' message without a status is recoverable",
    isRecoverableLlmError(new Error("Rate limit reached for model x on tokens per minute (TPM): Limit 2000"))
  );
  check("HTTP 401 is still recoverable (key revoked → use the platform key)", isRecoverableLlmError(Object.assign(new Error("401"), { status: 401 })));

  /* 2. A 413 from the user's own model must fail over to the next provider. */
  byokState.behavior = "413";
  platformState.calls = [];
  const after413 = await attemptProvider({
    target: byokTarget,
    convo,
    tools,
    isRecoverable: isRecoverableLlmError,
  });
  check("a 413 from the user's model fails the attempt", !after413.ok, after413.ok ? "unexpected success" : after413.reason);
  check("the 413 is reported as a provider error", !after413.ok && after413.reason === "provider_error");
  check("the failing model was not retried without streaming", byokState.calls.length === 1, `${byokState.calls.length} call(s)`);

  /* 3. A model that answers with nothing is a failed attempt, not a blank reply. */
  byokState.behavior = "empty";
  byokState.calls = [];
  const emptyOutcome = await attemptProvider({
    target: byokTarget,
    convo,
    tools,
    isRecoverable: isRecoverableLlmError,
  });
  check("an empty reply is treated as a failed attempt", !emptyOutcome.ok && emptyOutcome.reason === "empty_reply", emptyOutcome.ok ? "unexpected success" : emptyOutcome.reason);
  check("an empty reply is not a usable model reply", !isUsableReply({ content: "", calls: [] }));
  check("a reply with a tool call is usable", isUsableReply({ content: "", calls: [{ id: "1", name: "list_leads", args: "{}" }] }));

  /* 4. The platform provider answers when the user's model cannot. */
  platformState.behavior = "ok";
  platformState.calls = [];
  const platformOutcome = await attemptProvider({
    target: platformTarget,
    convo,
    tools,
    isRecoverable: isRecoverableLlmError,
  });
  check("the platform provider answers with text", platformOutcome.ok && platformOutcome.result.content.includes("top leads"));
  check("the platform provider was called once", platformState.calls.length === 1, platformState.calls.join(", "));

  /* 5. A revoked key (401) fails over too, and a healthy provider still answers. */
  byokState.behavior = "401";
  byokState.calls = [];
  platformState.calls = [];
  const after401 = await attemptProvider({
    target: byokTarget,
    convo,
    tools,
    isRecoverable: isRecoverableLlmError,
  });
  check("a 401 from the user's model fails the attempt", !after401.ok && after401.reason === "provider_error");
  // This is the loop the assistant runs: a failed attempt moves on to the next provider.
  const fallback = after401.ok
    ? after401
    : await attemptProvider({ target: platformTarget, convo, tools, isRecoverable: isRecoverableLlmError });
  check("a revoked key does not stop the platform provider", fallback.ok, fallback.ok ? fallback.result.content : fallback.reason);
  check("the platform provider answered the revoked-key turn", platformState.calls.length === 1, platformState.calls.join(", "));

  /* 6. A working user's model is used directly. */
  byokState.behavior = "ok";
  byokState.calls = [];
  platformState.calls = [];
  const okOutcome = await attemptProvider({
    target: byokTarget,
    convo,
    tools,
    isRecoverable: isRecoverableLlmError,
  });
  check("a working user's model answers", okOutcome.ok && okOutcome.result.content.includes("top leads"));
  check("the platform provider is not called when the user's model works", platformState.calls.length === 0);

  /* 7. A provider handover must not carry the previous provider's function-call metadata.
   *
   * Gemini 3 rejects a tool call another provider authored ("Function call is missing a
   * thought_signature", HTTP 400), so the handover has to pass the tool results as plain text. */
  const toolTurn = [
    {
      role: "assistant" as const,
      content: null,
      tool_calls: [{ id: "fc_123", type: "function" as const, function: { name: "list_leads", arguments: "{}" } }],
    },
    { role: "tool" as const, tool_call_id: "fc_123", content: '{"result":[{"name":"Acme"}]}' },
  ];
  const neutral = neutralizeToolTurn(toolTurn);
  check("a provider handover produces a neutral message", !!neutral && neutral.role === "user");
  const neutralText = String((neutral as { content?: string } | null)?.content ?? "");
  check("the neutral message carries the tool result", neutralText.includes("Acme"), neutralText.slice(0, 120));
  check("the neutral message carries the tool name", neutralText.includes("list_leads"));
  check("the neutral message has no function-call parts", !neutralText.includes("tool_call_id") && !neutralText.includes("functionCall"));
  check("an empty tool turn produces no neutral message", neutralizeToolTurn([]) === null);

  await byok.close();
  await platform.close();

  console.log("");
  if (failures) {
    console.error(`❌ ${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log("🎉 All assistant BYOK failover checks passed.");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ assistant BYOK test crashed:", err);
  process.exit(1);
});
