import { cookies } from "next/headers";
import { and, asc, eq } from "drizzle-orm";
import { assistantMessages, conversations, db } from "@/db";
import { ACTIVE_BUSINESS_COOKIE, getDbUser } from "@/lib/businesses";
import { runAssistantTurn } from "@/lib/ai/assistant/agent";
import { sanitizeOutputText } from "@/lib/ai/guardrails";
import type { AssistantModelSelection } from "@/lib/ai/user-providers";
import type { UiBlock } from "@/lib/ai/assistant/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const HISTORY_LIMIT = 20;

function sse(obj: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(obj)}\n\n`);
}

/**
 * POST { conversationId?, message } → SSE stream of { conversation | block | text | error | done }.
 * The conversation and both messages are persisted; blocks are validated server-side before storing.
 */
export async function POST(request: Request) {
  const [user, cookieStore, body] = await Promise.all([
    getDbUser(),
    cookies(),
    request.json().catch(() => null) as Promise<{
      conversationId?: string;
      message?: string;
      modelSelection?: AssistantModelSelection;
    } | null>,
  ]);
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });

  const message = body?.message?.trim();
  if (!message) return Response.json({ error: "Message is required." }, { status: 400 });
  const activeBusinessId = cookieStore.get(ACTIVE_BUSINESS_COOKIE)?.value ?? null;

  // Resolve the conversation (create on first message), scoped to the user.
  let conversationId = body?.conversationId;
  if (conversationId) {
    const [existing] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, user.id)))
      .limit(1);
    if (!existing) conversationId = undefined;
  }
  if (!conversationId) {
    const [created] = await db
      .insert(conversations)
      .values({ userId: user.id, title: message.slice(0, 60) })
      .returning({ id: conversations.id });
    conversationId = created.id;
  }

  const convId = conversationId;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(sse(obj));
      // Emit immediately so the UI shows live thinking state within ~50-150ms.
      send({ type: "conversation", id: convId });
      send({ type: "thinking_start" });

      const blocks: UiBlock[] = [];
      try {
        const [prior] = await Promise.all([
          db
            .select({ role: assistantMessages.role, content: assistantMessages.content })
            .from(assistantMessages)
            .where(eq(assistantMessages.conversationId, convId))
            .orderBy(asc(assistantMessages.createdAt))
            .limit(HISTORY_LIMIT),
          db.insert(assistantMessages).values({ conversationId: convId, role: "user", content: message }),
          db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, convId)),
        ]);

        const history = prior
          .filter(
            (m) =>
              (m.role === "user" || m.role === "assistant") &&
              !m.content.startsWith("Sorry — something went wrong") &&
              !m.content.startsWith("Error:")
          )
          .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

        const result = await runAssistantTurn({
          userId: user.id,
          activeBusinessId,
          history,
          message,
          modelSelection: body?.modelSelection,
          onThinking: (delta) => send({ type: "thinking_delta", text: delta }),
          onToolStep: (step) => send({ type: "tool_step", step }),
          onBlock: (block) => {
            blocks.push(block);
            send({ type: "block", block });
          },
          onText: (delta) => send({ type: "text_delta", text: delta }),
          onNotice: (text) => send({ type: "notice", text }),
        });

        await db.insert(assistantMessages).values({ conversationId: convId, role: "assistant", content: result.text, blocks: result.blocks });
        send({ type: "text", text: result.text });
        send({ type: "done" });
      } catch (err) {
        const text = "Sorry — something went wrong handling that request.";
        console.error("[assistant] turn failed:", err);
        await db
          .insert(assistantMessages)
          .values({ conversationId: convId, role: "assistant", content: text, blocks })
          .catch(() => {});
        send({ type: "error", error: sanitizeOutputText((err as Error).message || text) });
        send({ type: "done" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
