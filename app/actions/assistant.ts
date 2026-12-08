"use server";

import { revalidatePath } from "next/cache";
import { and, asc, desc, eq } from "drizzle-orm";
import { assistantMessages, conversations, db } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { performAssistantAction } from "@/lib/ai/assistant/perform";
import { sanitizeOutputText } from "@/lib/ai/guardrails";

export async function listConversationsAction(): Promise<{ conversations: { id: string; title: string; updatedAt: string }[] }> {
  try {
    const user = await getDbUser();
    if (!user) return { conversations: [] };
    const rows = await db
      .select({ id: conversations.id, title: conversations.title, updatedAt: conversations.updatedAt })
      .from(conversations)
      .where(eq(conversations.userId, user.id))
      .orderBy(desc(conversations.updatedAt))
      .limit(50);
    return { conversations: rows.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updatedAt.toISOString() })) };
  } catch (err) {
    console.warn("[assistant] listConversationsAction failed:", (err as Error).message);
    return { conversations: [] };
  }
}

export type AssistantMessageDto = {
  id: string;
  role: string;
  content: string;
  blocks: unknown[];
  createdAt: string;
};

export async function getConversationAction(id: string): Promise<{ messages: AssistantMessageDto[] }> {
  const user = await getDbUser();
  if (!user) return { messages: [] };
  const [conversation] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, user.id)))
    .limit(1);
  if (!conversation) return { messages: [] };

  const rows = await db
    .select()
    .from(assistantMessages)
    .where(eq(assistantMessages.conversationId, id))
    .orderBy(asc(assistantMessages.createdAt));
  return {
    messages: rows.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.role === "assistant" ? sanitizeOutputText(m.content) : m.content,
      blocks: m.blocks,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

export async function deleteConversationAction(id: string): Promise<{ success: boolean }> {
  const user = await getDbUser();
  if (!user) return { success: false };
  await db.delete(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, user.id)));
  revalidatePath("/assistant");
  return { success: true };
}

/**
 * Executes a proposed action the user confirmed in the chat (or submitted via a rendered form).
 * Authenticates, then delegates to the shared executor (also used by autonomous background tasks).
 */
export async function executeAssistantAction(input: {
  action: string;
  params: Record<string, unknown>;
}): Promise<{ success: boolean; message?: string; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };
  const result = await performAssistantAction(user.id, String(input.action ?? ""), (input.params ?? {}) as Record<string, unknown>);
  if (result.success) {
    revalidatePath("/assistant");
    revalidatePath("/leads");
  }
  return result;
}
