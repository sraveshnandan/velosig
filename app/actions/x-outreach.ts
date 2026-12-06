"use server";

import { revalidatePath } from "next/cache";
import { getDbUser } from "@/lib/businesses";
import { draftOutreachForLeads } from "@/lib/outreach/create";
import { dispatchOutreachSend } from "@/lib/outreach/dispatch";
import {
  approveMany,
  approveOne,
  editDraft,
  hasSending,
  listOutreach,
  nextQueued,
  outreachCounts,
  skipOne,
  type OutreachStatus,
} from "@/lib/outreach/queue";
import type { OutreachItem } from "@/db";

export type OutreachDto = {
  id: string;
  leadId: string | null;
  channel: string;
  handle: string;
  name: string | null;
  url: string;
  message: string;
  status: string;
  error: string | null;
  createdAt: string;
  sentAt: string | null;
};

function toDto(r: OutreachItem): OutreachDto {
  return {
    id: r.id,
    leadId: r.leadId,
    channel: r.channel,
    handle: r.targetHandle,
    name: r.targetName,
    url: r.targetUrl,
    message: r.message,
    status: r.status,
    error: r.error,
    createdAt: r.createdAt.toISOString(),
    sentAt: r.sentAt ? r.sentAt.toISOString() : null,
  };
}

async function kickQueue(userId: number) {
  if (await hasSending(userId)) return;
  const next = await nextQueued(userId);
  if (next) await dispatchOutreachSend(next.id);
}

export async function listOutreachAction(): Promise<{ items: OutreachDto[]; counts: Record<string, number> }> {
  const user = await getDbUser();
  if (!user) return { items: [], counts: {} };
  const [items, counts] = await Promise.all([listOutreach(user.id), outreachCounts(user.id)]);
  return { items: items.map(toDto), counts };
}

/** Writes personalized drafts for the top X leads (the Outreach page's "Draft DMs" button). */
export async function draftXOutreachAction(input: { limit?: number; minScore?: number } = {}): Promise<{ success: boolean; drafted: number; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, drafted: 0, error: "Unauthorized" };
  const result = await draftOutreachForLeads(user.id, {
    limit: Math.min(Math.max(1, Math.round(input.limit ?? 10)), 25),
    minScore: typeof input.minScore === "number" ? input.minScore : undefined,
  });
  revalidatePath("/outreach");
  if (!result.drafted.length) {
    return { success: false, drafted: 0, error: result.alreadyQueued ? "Every matching X lead is already in the queue." : "No new X leads to draft for — run an X search first." };
  }
  return { success: true, drafted: result.drafted.length };
}

export async function updateOutreachAction(id: string, message: string): Promise<{ success: boolean; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };
  const ok = await editDraft(user.id, id, message);
  if (!ok) return { success: false, error: "The message couldn't be saved." };
  revalidatePath("/outreach");
  return { success: true };
}

export async function approveOutreachAction(id: string): Promise<{ success: boolean; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };
  const ok = await approveOne(user.id, id);
  if (!ok) return { success: false, error: "That draft is not waiting for approval." };
  revalidatePath("/outreach");
  await kickQueue(user.id);
  return { success: true };
}

export async function approveAllOutreachAction(ids?: string[]): Promise<{ success: boolean; approved: number }> {
  const user = await getDbUser();
  if (!user) return { success: false, approved: 0 };
  const approved = await approveMany(user.id, ids);
  revalidatePath("/outreach");
  if (approved) await kickQueue(user.id);
  return { success: true, approved };
}

export async function skipOutreachAction(id: string): Promise<{ success: boolean }> {
  const user = await getDbUser();
  if (!user) return { success: false };
  const ok = await skipOne(user.id, id);
  revalidatePath("/outreach");
  return { success: ok };
}

/** Retry a failed/blocked item directly (re-queues it and kicks the worker). */
export async function retryOutreachAction(id: string): Promise<{ success: boolean }> {
  const user = await getDbUser();
  if (!user) return { success: false };
  const ok = await approveOne(user.id, id);
  revalidatePath("/outreach");
  if (ok) await kickQueue(user.id);
  return { success: ok };
}

export async function outreachStatusAction(id: string): Promise<{ status: string; error: string | null } | null> {
  const user = await getDbUser();
  if (!user) return null;
  const items = await listOutreach(user.id, { limit: 200 });
  const row = items.find((i) => i.id === id);
  return row ? { status: row.status as OutreachStatus, error: row.error } : null;
}
