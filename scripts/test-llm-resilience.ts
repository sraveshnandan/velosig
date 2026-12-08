/**
 * Offline verification of the LLM failover / timeout resilience layer.
 *
 * Spins up two local OpenAI-compatible mock servers (Gemini + Cerebras) and checks that:
 *  1. a Gemini 429/503 never surfaces to the caller — the run falls over to the next model and then
 *     to Cerebras;
 *  2. after a provider was marked unhealthy, the healthy provider is tried first;
 *  3. provider timeouts ("Request timed out.", the OpenAI SDK message the user saw) are classified
 *     as recoverable/timeout errors, so the lead agent can retry instead of failing the run.
 *
 * Run with: node --conditions=react-server scripts/test-llm-resilience.ts
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import OpenAI from "openai";
import { z } from "zod";

type Behavior = "ok" | "429" | "503" | "hang";

type MockState = { behavior: (model: string) => Behavior; calls: string[] };

function startMock(state: MockState): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      let model = "unknown";
      try {
        model = (JSON.parse(raw) as { model?: string }).model ?? model;
      } catch {}
      state.calls.push(model);
      const behavior = state.behavior(model);
      if (behavior === "hang") return; // never respond — the SDK timeout must fire
      if (behavior !== "ok") {
        res.writeHead(Number(behavior), { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { message: `mock ${behavior} for ${model}`, type: "mock_error" } }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "chatcmpl-mock",
          object: "chat.completion",
          created: 1,
          model,
          choices: [{ index: 0, message: { role: "assistant", content: '{"ok":true}' }, finish_reason: "stop" }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        })
      );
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
  const geminiState: MockState = { behavior: () => "429", calls: [] };
  const cerebrasState: MockState = { behavior: () => "ok", calls: [] };
  const byokState: MockState = { behavior: () => "ok", calls: [] };
  const gemini = await startMock(geminiState);
  const cerebras = await startMock(cerebrasState);
  const byokServer = await startMock(byokState);

  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_BASE_URL = gemini.url;
  process.env.GEMINI_MODEL = "gemini-3.1-flash-lite";
  process.env.CEREBRAS_API_KEY = "test-cerebras-key";
  process.env.CEREBRAS_BASE_URL = cerebras.url;
  process.env.AUTH_SECRET_KEY = "offline-resilience-test-secret";

  // Imported after the env is set: the module builds its clients on first use. A runtime URL is used
  // because Node's type stripping requires the explicit .ts extension, which tsc rejects in imports.
  const moduleUrl = new URL("../lib/ai/gemini.ts", import.meta.url).href;
  const { geminiJson, isRecoverableLlmError, isTimeoutError, chatCompletionWithFallback } = (await import(
    moduleUrl
  )) as typeof import("../lib/ai/gemini");

  const schema = z.object({ ok: z.boolean() });

  /* 1. Gemini exhausted (429) → every Gemini model is tried, then Cerebras answers. */
  const t0 = Date.now();
  const out = await geminiJson(schema, "reply with json", "hello");
  const elapsed = Date.now() - t0;
  check("429 on Gemini falls over to Cerebras and returns data", out?.ok === true, JSON.stringify(out));
  // FALLBACK_MODELS overlaps the primary model, so the unique Gemini targets are
  // gemini-3.1-flash-lite and gemini-3.8-flash.
  check("every Gemini fallback model was attempted", geminiState.calls.length === 2, geminiState.calls.join(", "));
  check("Cerebras answered once", cerebrasState.calls.length === 1, cerebrasState.calls.join(", "));
  check("failover was fast (< 5 s, no retry backoff)", elapsed < 5_000, `${elapsed} ms`);

  /* 2. The unhealthy provider is now cooling down, so the healthy one is tried first. */
  geminiState.behavior = () => "ok";
  cerebrasState.calls = [];
  geminiState.calls = [];
  await geminiJson(schema, "reply with json", "again");
  check("a cooling-down provider is skipped in favour of the healthy one", cerebrasState.calls.length === 1, `cerebras: ${cerebrasState.calls.join(", ") || "none"}; gemini: ${geminiState.calls.join(", ") || "none"}`);

  /* 3. chatCompletionWithFallback returns a usable completion. */
  const completion = await chatCompletionWithFallback({
    model: "gemini-3.8-flash",
    messages: [{ role: "user", content: "hi" }],
  });
  check("chatCompletionWithFallback returns a completion", !!completion.choices[0]?.message);

  /* 4. Timeout classification (the exact error the user saw: "Request timed out."). */
  const sdkTimeout = Object.assign(new Error("Request timed out."), { name: "APIConnectionTimeoutError" });
  check('SDK "Request timed out." is a timeout', isTimeoutError(sdkTimeout));
  check('SDK "Request timed out." is recoverable', isRecoverableLlmError(sdkTimeout));
  const socketTimeout = Object.assign(new Error("socket hang up"), { code: "ETIMEDOUT" });
  check("ETIMEDOUT socket error is a timeout", isTimeoutError(socketTimeout));
  const undiciTimeout = new Error("Connect Timeout Error", { cause: { code: "UND_ERR_CONNECT_TIMEOUT", message: "Connect Timeout Error" } });
  check("UND_ERR_CONNECT_TIMEOUT is a timeout", isTimeoutError(undiciTimeout));
  check("a plain 400 is not a timeout", !isTimeoutError(new Error("invalid request")));

  /* 5. BYOK runs first and platform models remain the safety net. */
  const userClient = new OpenAI({ apiKey: "user-test-key", baseURL: byokServer.url, timeout: 1_000, maxRetries: 0 });
  const byokTarget = { provider: "openai", client: userClient, model: "user-model", temperature: 0.1 };
  byokState.behavior = () => "ok";
  byokState.calls = [];
  cerebrasState.calls = [];
  const userResult = await geminiJson(schema, "reply with json", "use my provider", { targets: [byokTarget] });
  check("BYOK model is tried first and returns its completion", userResult?.ok === true, byokState.calls.join(", "));
  check("platform fallback is untouched when BYOK succeeds", cerebrasState.calls.length === 0, cerebrasState.calls.join(", "));
  const savedGeminiKey = process.env.GEMINI_API_KEY;
  const savedCerebrasKey = process.env.CEREBRAS_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.CEREBRAS_API_KEY;
  const byokWithoutPlatformKeys = await geminiJson(schema, "reply with json", "no platform key", { targets: [byokTarget] });
  check("BYOK still works when platform provider keys are not configured", byokWithoutPlatformKeys?.ok === true);
  process.env.GEMINI_API_KEY = savedGeminiKey;
  process.env.CEREBRAS_API_KEY = savedCerebrasKey;

  let byokFailureNotified = false;
  byokState.behavior = () => "429";
  byokState.calls = [];
  cerebrasState.calls = [];
  const fallbackResult = await geminiJson(schema, "reply with json", "fall back for me", {
    targets: [{ ...byokTarget, onFailure: () => { byokFailureNotified = true; } }],
  });
  check("BYOK quota error notifies its circuit breaker", byokFailureNotified);
  check("platform model answers after BYOK quota failure", fallbackResult?.ok === true, cerebrasState.calls.join(", "));

  /* 6. AI credentials are authenticated ciphertext, never plaintext at rest. */
  const secretsModule = await import(new URL("../lib/ai/provider-secrets.ts", import.meta.url).href);
  const plaintextKey = "test-provider-api-key-not-stored-plaintext";
  const encryptedKey = secretsModule.encryptProviderSecret(plaintextKey);
  check("encrypted provider credential is not plaintext", encryptedKey !== plaintextKey && !encryptedKey.includes(plaintextKey));
  check("encrypted provider credential decrypts with configured app secret", secretsModule.decryptProviderSecret(encryptedKey) === plaintextKey);
  process.env.AUTH_SECRET_KEY = "different-secret";
  let badKeyRejected = false;
  try { secretsModule.decryptProviderSecret(encryptedKey); } catch { badKeyRejected = true; }
  check("wrong app secret cannot decrypt the saved credential", badKeyRejected);
  process.env.AUTH_SECRET_KEY = "offline-resilience-test-secret";
  const safeConfig = secretsModule.redactIntegrationConfig({ apiKeyEncrypted: encryptedKey, model: "user-model" });
  check("credential redaction never serializes ciphertext", !JSON.stringify(safeConfig).includes(encryptedKey) && safeConfig.model === "user-model");

  /* 7. A real hanging socket trips the OpenAI SDK timeout and is classified. */
  const hangingState: MockState = { behavior: () => "hang", calls: [] };
  const hangingServer = await startMock(hangingState);
  const hangingClient = new OpenAI({ apiKey: "test", baseURL: hangingServer.url, timeout: 100, maxRetries: 0 });
  let actualTimeout: unknown = null;
  try {
    await hangingClient.chat.completions.create({ model: "hang", messages: [{ role: "user", content: "hi" }] });
  } catch (err) {
    actualTimeout = err;
  }
  check("hanging HTTP request is classified as timeout", actualTimeout != null && isTimeoutError(actualTimeout), (actualTimeout as Error)?.name);
  await hangingServer.close();

  /* 8. When every provider fails the call throws, and the error is still recoverable for retries. */
  geminiState.behavior = () => "503";
  cerebrasState.behavior = () => "503";
  let thrown: unknown = null;
  try {
    // Force a fresh provider selection by exhausting the cooldown path: all targets return 503.
    await geminiJson(schema, "reply with json", "down");
  } catch (err) {
    thrown = err;
  }
  check("all-providers-down surfaces an error", thrown != null);
  check("all-providers-down error is recoverable (not a hard failure)", thrown != null && isRecoverableLlmError(thrown));

  await gemini.close();
  await cerebras.close();
  await byokServer.close();

  console.log("");
  if (failures) {
    console.error(`❌ ${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log("🎉 All LLM resilience checks passed.");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ resilience test crashed:", err);
  process.exit(1);
});
