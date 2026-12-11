import { z } from "zod";

/** Lead statuses that exist in the `lead_status` enum. */
export const LEAD_STATUSES = ["new", "contacted", "replied", "ignored"] as const;
export type LeadStatusValue = (typeof LEAD_STATUSES)[number];

/** Channels the assistant can forward a lead's status to (wired providers only). */
export const FORWARD_CHANNELS = ["telegram", "email"] as const;
export type ForwardChannel = (typeof FORWARD_CHANNELS)[number];

export type AssistantLeadRow = {
  id: string;
  businessId: string;
  businessName: string;
  platform: string;
  name: string;
  username: string | null;
  company: string | null;
  role: string | null;
  score: number;
  status: string;
  email: string | null;
  postUrl: string;
  profileUrl: string | null;
  authorImageUrl: string | null;
  postImageUrl: string | null;
  reason: string | null;
  notes: string | null;
  tags: string[];
};

export type ActivityItem = {
  channel: string;
  status: string;
  subject: string | null;
  at: string;
};

/**
 * Generative-UI blocks. The server (never the model) decides which blocks to emit,
 * and the client renders only these whitelisted shapes.
 */
export type FormField = {
  name: string;
  label: string;
  type?: "text" | "email" | "textarea" | "select";
  placeholder?: string;
  value?: string;
  required?: boolean;
  options?: string[];
};

export type UiBlock =
  | { type: "lead_table"; props: { title?: string; leads: AssistantLeadRow[]; total: number } }
  | { type: "lead_card"; props: { lead: AssistantLeadRow; activity: ActivityItem[] } }
  | { type: "confirm_action"; props: { action: string; label: string; summary: string; params: Record<string, unknown> } }
  | { type: "notice"; props: { tone: "info" | "warn" | "success"; text: string } }
  | { type: "stats"; props: { title?: string; items: { label: string; value: string; hint?: string }[] } }
  | { type: "list"; props: { title?: string; items: { title: string; subtitle?: string; badge?: string }[] } }
  | { type: "timeline"; props: { title?: string; items: { at: string; title: string; detail?: string; tone?: "info" | "warn" | "success" }[] } }
  | { type: "bar_chart"; props: { title?: string; data: { label: string; value: number }[] } }
  | { type: "form"; props: { action: string; title: string; description?: string; submitLabel: string; params: Record<string, unknown>; fields: FormField[] } }
  | { type: "preview"; props: { title?: string; label: string; url: string; hint?: string } }
  | { type: "image"; props: { dataUrl: string; alt?: string } }
  | {
      type: "task";
      props: {
        id: string;
        title: string;
        status: string;
        mode: string;
        progress: number;
        turns: number;
        stepBudget: number;
        result?: string | null;
        error?: string | null;
        steps?: { kind: string; name?: string | null; detail?: string | null }[];
      };
    }
  | {
      type: "outreach";
      props: {
        items: { id: string; name: string; handle: string; message: string; status: string }[];
        total: number;
        drafts?: number;
      };
    }
  | {
      type: "action_links";
      props: {
        title?: string;
        description?: string;
        links: { label: string; href: string; description?: string }[];
      };
    }
  | {
      type: "lead_run_launcher";
      props: {
        businessId: string;
        businessName: string;
        defaultMode?: "quick" | "deep";
      };
    }
  | {
      type: "export_leads";
      props: {
        businessId: string;
        businessName: string;
        total: number;
        leads: AssistantLeadRow[];
      };
    };

export const leadRowSchema: z.ZodType<AssistantLeadRow> = z.object({
  id: z.string(),
  businessId: z.string(),
  businessName: z.string(),
  platform: z.string(),
  name: z.string(),
  username: z.string().nullable(),
  company: z.string().nullable(),
  role: z.string().nullable(),
  score: z.number(),
  status: z.string(),
  email: z.string().nullable(),
  postUrl: z.string(),
  profileUrl: z.string().nullable(),
  authorImageUrl: z.string().nullable(),
  postImageUrl: z.string().nullable(),
  reason: z.string().nullable(),
  notes: z.string().nullable(),
  tags: z.array(z.string()),
});

export const activityItemSchema: z.ZodType<ActivityItem> = z.object({
  channel: z.string(),
  status: z.string(),
  subject: z.string().nullable(),
  at: z.string(),
});

export const uiBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("lead_table"), props: z.object({ title: z.string().optional(), leads: z.array(leadRowSchema), total: z.number() }) }),
  z.object({ type: z.literal("lead_card"), props: z.object({ lead: leadRowSchema, activity: z.array(activityItemSchema) }) }),
  z.object({
    type: z.literal("confirm_action"),
    props: z.object({ action: z.string(), label: z.string(), summary: z.string(), params: z.record(z.string(), z.unknown()) }),
  }),
  z.object({ type: z.literal("notice"), props: z.object({ tone: z.enum(["info", "warn", "success"]), text: z.string() }) }),
]);

export const uiBlocksSchema = z.array(uiBlockSchema);

/** Formats a lead row for a one-line human/agent summary. */
export function leadLabel(lead: AssistantLeadRow) {
  const who = lead.name || lead.username || "Unknown";
  return `${who} · ${lead.platform} · ${lead.score}/100 · ${lead.status}`;
}
