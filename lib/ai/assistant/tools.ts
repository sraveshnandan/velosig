import "server-only";

import { and, count, desc, eq, gte, ilike, inArray, or, sql } from "drizzle-orm";
import type { ChatCompletionFunctionTool } from "openai/resources/chat/completions";
import { businesses, db, integrations, leadAlerts, leadRuns, leadSchedules, leads, outreachLogs, pipelines, type LeadPlatform } from "@/db";
import { createLeadRun, getDashboardData } from "@/lib/leads";
import { getUsage } from "@/lib/plans";
import { startLeadRun } from "@/lib/jobs/runner";
import { parseSearchScope, SEARCH_SCOPE_VALUES } from "@/lib/search-scope";
import { createSchedule } from "@/lib/jobs/scheduler";
import { scheduleSchema } from "@/lib/schedule-schema";
import { isSafeWebhookUrl } from "@/lib/alerts/webhook";
import { computersConfigured, getPreviewUrl, screenshot } from "@/lib/computer/client";
import { connectedPlatforms, getComputerRow, getRunningComputer, refreshComputerState, startUserComputer, stopUserComputer } from "@/lib/computer/store";
import { notifyOwnerContacted, notifyOwnerText } from "@/lib/ai/assistant/notify";
import { createTask } from "@/lib/agent/tasks";
import { dispatchAgentTask } from "@/lib/agent/dispatch";
import { draftOutreachForLeads } from "@/lib/outreach/create";
import { approveMany, hasSending, listOutreach, nextQueued } from "@/lib/outreach/queue";
import { dispatchOutreachSend } from "@/lib/outreach/dispatch";
import {
  FORWARD_CHANNELS,
  LEAD_STATUSES,
  type AssistantLeadRow,
  type ForwardChannel,
  type LeadStatusValue,
  type UiBlock,
} from "@/lib/ai/assistant/types";

export type AssistantToolContext = { userId: number };
export type AssistantToolResult = { result: unknown; blocks: UiBlock[] };

const str = (description: string) => ({ type: "string", description });
const PLATFORMS: readonly string[] = ["reddit", "hackernews", "bluesky", "github", "x", "linkedin", "web", "instagram", "facebook"];
const AUTOMATION_CHANNELS: readonly string[] = ["telegram", "whatsapp", "slack", "discord", "email"];

export const ASSISTANT_TOOLS: ChatCompletionFunctionTool[] = [
  {
    type: "function",
    function: {
      name: "list_leads",
      description:
        "List the user's leads across all their businesses, hottest first. Use this to answer 'show me my leads', filter by status/score/platform/tag, or find a lead by name/company/email.",
      parameters: {
        type: "object",
        properties: {
          businessId: str("Optional business id to scope to one business"),
          status: { type: "string", enum: [...LEAD_STATUSES], description: "Filter by lead status" },
          minScore: { type: "number", description: "Only leads with score >= this (0-100)" },
          platform: str(`Optional platform filter: ${PLATFORMS.join(", ")}`),
          query: str("Optional free-text match on name, username, company, or email"),
          tag: str("Optional tag filter"),
          limit: { type: "number", description: "Max rows (default 25, max 100)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_lead",
      description: "Get one lead's full record plus its outreach/activity history.",
      parameters: { type: "object", properties: { leadId: str("Lead UUID") }, required: ["leadId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "update_lead",
      description:
        "Update a lead's record: name, username, role, company, company domain, location, email, status, notes, or tags. Use to correct or enrich contact details. Only the fields you pass are changed.",
      parameters: {
        type: "object",
        properties: {
          leadId: str("Lead UUID"),
          personName: str("Contact full name"),
          username: str("Handle, without the @"),
          role: str("Job title"),
          company: str("Company name"),
          companyDomain: str("Company domain, e.g. acme.com"),
          location: str("Location"),
          email: str("Verified public email"),
          status: { type: "string", enum: [...LEAD_STATUSES] },
          notes: str("Replace the lead's notes"),
          tags: { type: "array", items: { type: "string" }, description: "Replace the lead's tags" },
        },
        required: ["leadId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_lead",
      description: "Add a new lead record to one of the user's businesses (e.g. a contact they found elsewhere).",
      parameters: {
        type: "object",
        properties: {
          businessId: str("Business UUID (call list_businesses if unsure)"),
          postUrl: str("Source URL of the post/profile"),
          platform: str(`One of: ${PLATFORMS.join(", ")}`),
          personName: str("Contact name"),
          username: str("Handle"),
          role: str("Role"),
          company: str("Company"),
          companyDomain: str("Company domain"),
          location: str("Location"),
          email: str("Email"),
          notes: str("Notes"),
          tags: { type: "array", items: { type: "string" } },
        },
        required: ["businessId", "postUrl"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_lead_note",
      description: "Append a timestamped note to a lead's record. Use for call notes, next steps, or context.",
      parameters: { type: "object", properties: { leadId: str("Lead UUID"), note: str("The note to add") }, required: ["leadId", "note"] },
    },
  },
  {
    type: "function",
    function: {
      name: "set_lead_tags",
      description: "Add or replace tags on a lead to group it (e.g. 'enterprise', 'pricing', 'follow-up').",
      parameters: {
        type: "object",
        properties: {
          leadId: str("Lead UUID"),
          tags: { type: "array", items: { type: "string" }, description: "Tags to apply" },
          mode: { type: "string", enum: ["add", "replace"], description: "Default 'replace'" },
        },
        required: ["leadId", "tags"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_lead_status",
      description: "Update a single lead's status (new, contacted, replied, ignored). Updates our record only; sends nothing.",
      parameters: {
        type: "object",
        properties: { leadId: str("Lead UUID"), status: { type: "string", enum: [...LEAD_STATUSES] } },
        required: ["leadId", "status"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "bulk_set_lead_status",
      description:
        "Update the status of many leads at once, using the same filters as list_leads (e.g. 'mark all hot Reddit leads as contacted'). Reversible.",
      parameters: {
        type: "object",
        properties: {
          status: { type: "string", enum: [...LEAD_STATUSES], description: "New status to apply" },
          fromStatus: { type: "string", enum: [...LEAD_STATUSES], description: "Only leads currently in this status" },
          businessId: str("Optional business id"),
          minScore: { type: "number" },
          platform: str("Optional platform filter"),
          query: str("Optional name/company/email match"),
          tag: str("Optional tag filter"),
        },
        required: ["status"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_forward_lead_status",
      description:
        "Propose sending a lead's current record to the user's own configured channel (telegram or email). This does NOT send: it shows a confirmation card the user must click. Call this whenever the user asks to forward/share/send a lead's record.",
      parameters: {
        type: "object",
        properties: { leadId: str("Lead UUID"), channel: { type: "string", enum: [...FORWARD_CHANNELS] } },
        required: ["leadId", "channel"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_latest_updates",
      description:
        "Summarize the latest activity across the user's businesses: recent lead runs, new leads, replies, and upcoming schedules. Use for 'what's new', 'any updates', or 'status'.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "render_create_lead_form",
      description:
        "Show the user a form to add a lead manually (used when they want to add a lead but haven't given every field).",
      parameters: { type: "object", properties: { businessId: str("Optional business id; defaults to the newest business") } },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_send_outreach_email",
      description:
        "Propose sending the drafted cold email for a lead via the user's connected email provider. Shows a confirmation card; sends nothing until the user clicks.",
      parameters: { type: "object", properties: { leadId: str("Lead UUID") }, required: ["leadId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_run_follow_ups",
      description:
        "Propose running the follow-up drip for a business (sends due follow-ups to leads who haven't replied). Shows a confirmation card.",
      parameters: { type: "object", properties: { businessId: str("Business UUID") }, required: ["businessId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "start_lead_search",
      description:
        "Start a new lead search for a business. Use when the user asks to find/generate new leads. Note: this consumes their daily search quota.",
      parameters: {
        type: "object",
        properties: {
          businessId: str("Business UUID"),
          mode: { type: "string", enum: ["quick", "deep"] },
          scope: { type: "string", enum: [...SEARCH_SCOPE_VALUES], description: "Target audience: all, individual, company, or enterprise" },
        },
        required: ["businessId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_businesses",
      description: "List the user's businesses with id, name, website and analysis status.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_pipelines",
      description: "List the user's pipelines (automation rules) with channels and thresholds.",
      parameters: { type: "object", properties: { businessId: str("Optional business id filter") } },
    },
  },
  {
    type: "function",
    function: {
      name: "list_integrations",
      description: "List the user's connected integrations (provider, category, enabled). Never returns secrets.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "create_automation_rule",
      description:
        "Create an automation rule (pipeline) for a business: when a lead scoring >= minScore is found, alert/send on the chosen channels. Use for 'from now on alert me whenever a hot lead appears'.",
      parameters: {
        type: "object",
        properties: {
          businessId: str("Business UUID"),
          name: str("Rule name"),
          minScore: { type: "number", description: "Threshold 0-100 (default 80)" },
          mode: { type: "string", enum: ["human_in_loop", "autopilot"] },
          channels: { type: "array", items: { type: "string", enum: [...AUTOMATION_CHANNELS] } },
        },
        required: ["businessId", "channels"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_automation_rule",
      description: "Update an existing automation rule: threshold, mode, channels, name, or enable/disable.",
      parameters: {
        type: "object",
        properties: {
          pipelineId: str("Pipeline UUID"),
          name: str("New name"),
          minScore: { type: "number" },
          mode: { type: "string", enum: ["human_in_loop", "autopilot"] },
          channels: { type: "array", items: { type: "string" } },
          enabled: { type: "boolean" },
        },
        required: ["pipelineId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_automation_enabled",
      description: "Enable or pause an automation rule.",
      parameters: { type: "object", properties: { pipelineId: str("Pipeline UUID"), enabled: { type: "boolean" } }, required: ["pipelineId", "enabled"] },
    },
  },
  {
    type: "function",
    function: {
      name: "create_alert_webhook",
      description: "Add a webhook alert (Slack, Discord, or generic) that fires when a qualifying lead is found.",
      parameters: {
        type: "object",
        properties: {
          webhookUrl: str("https:// webhook URL"),
          webhookType: { type: "string", enum: ["slack", "discord", "generic"] },
          minScore: { type: "number" },
          businessId: str("Optional business UUID (omit for all businesses)"),
        },
        required: ["webhookUrl"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_schedule",
      description: "Create a recurring lead-search schedule for a business (Pro). Fires automatically on the chosen days/time in the user's timezone.",
      parameters: {
        type: "object",
        properties: {
          businessId: str("Business UUID"),
          frequency: { type: "string", enum: ["daily", "weekdays", "weekly"] },
          timeOfDay: str("24h time, e.g. 09:30"),
          timezone: str("IANA timezone, e.g. Asia/Kolkata"),
          mode: { type: "string", enum: ["quick", "deep"] },
          dayOfWeek: { type: "number", description: "0=Sunday … 6=Saturday (required for weekly)" },
        },
        required: ["businessId", "frequency", "timeOfDay", "timezone"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "computer_status",
      description: "Check the user's Cloud Computer state and which social accounts are connected.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "computer_start",
      description: "Start the user's Cloud Computer (Linux + Chrome) and return a live preview link. Use before a deep social task.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "computer_preview",
      description: "Get a live view link for the user's running Cloud Computer so they can watch or take over.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "computer_screenshot",
      description: "Take a screenshot of the running Cloud Computer and show it in chat.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "computer_stop",
      description: "Stop the user's Cloud Computer to save credits (sign-ins are kept).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "start_background_task",
      description:
        "Hand a long / multi-step job to a background agent that keeps working after this chat turn and notifies the user when done. Use when the user assigns a task like 'contact these leads', 'email everyone above 80', 'tag all my Reddit leads', or 'set up something recurring'. Returns immediately with a task id.",
      parameters: {
        type: "object",
        properties: {
          title: str("Short task title, e.g. 'Email hot Xecurecode leads'"),
          instruction: str("The full instruction for the background agent, with every detail it needs"),
          businessId: str("Optional business UUID to scope the task"),
          mode: { type: "string", enum: ["autopilot", "approve"], description: "Default autopilot" },
        },
        required: ["title", "instruction"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "draft_x_outreach",
      description:
        "Write personalized X (Twitter) DMs for the user's X leads and put them in the approval queue. NOTHING is sent by this tool: the user reviews and approves each message on /outreach. Use when asked to 'reach out to the X leads', 'DM them', 'write DMs', or 'contact these people on X'.",
      parameters: {
        type: "object",
        properties: {
          businessId: str("Optional business UUID to scope the leads"),
          leadIds: { type: "array", items: { type: "string" }, description: "Specific lead UUIDs to draft for (optional)" },
          minScore: { type: "number", description: "Only leads with score >= this (default 0)" },
          limit: { type: "number", description: "How many drafts to write (default 10, max 25)" },
          tone: str("Optional tone, e.g. 'casual', 'direct', 'technical'"),
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "approve_x_outreach",
      description:
        "Send the user's drafted X DMs. Only call this after the user explicitly says to send/approve them. Sends one at a time from their own X account on the cloud computer, after a human decision.",
      parameters: {
        type: "object",
        properties: {
          ids: { type: "array", items: { type: "string" }, description: "Specific draft ids; omit to approve all drafts" },
          confirm: { type: "boolean", description: "Must be true — the user confirmed sending" },
        },
        required: ["confirm"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_dashboard_overview",
      description:
        "Show the full dashboard overview (Leads found, Hot leads, Emails found, Contacted, plus a 7-day chart and platform breakdown) for a business.",
      parameters: {
        type: "object",
        properties: {
          businessId: str("Business UUID (defaults to active business)"),
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "open_lead_generator",
      description:
        "Render an interactive Lead Generator card inside the chat so the user can choose Quick Search or Deep Search and launch a scan with 1 click.",
      parameters: {
        type: "object",
        properties: {
          businessId: str("Business UUID (defaults to active business)"),
          defaultMode: { type: "string", enum: ["quick", "deep"], description: "Pre-selected scan mode" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "export_leads",
      description:
        "Render an interactive Export Leads card with 1-click Download CSV and Download JSON buttons right in the chat.",
      parameters: {
        type: "object",
        properties: {
          businessId: str("Optional business UUID to filter"),
          status: { type: "string", enum: [...LEAD_STATUSES] },
          minScore: { type: "number" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_billing_usage",
      description:
        "Show the user's current plan (Free or Pro), daily searches used/remaining, reset time, and a link to manage billing.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_marketplace_integrations",
      description:
        "List the user's connected Marketplace integrations (AI model BYOK, Alerts, Company Inboxes, CRMs, and email-enrichment keys like Hunter/Prospeo/Apollo/Snov) with a direct link to Marketplace.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "navigate_to",
      description:
        "Render a direct navigation card with 1-click links to the exact Velosig page(s) the user needs (/dashboard, /leads, /marketplace, /alerts, /pipelines, /schedules, /billing, /connect).",
      parameters: {
        type: "object",
        properties: {
          title: str("Short card title"),
          destinations: {
            type: "array",
            items: {
              type: "string",
              enum: ["dashboard", "leads", "marketplace", "alerts", "pipelines", "schedules", "billing", "connect"],
            },
            description: "Which pages to link to",
          },
        },
        required: ["destinations"],
      },
    },
  },
];

type Args = {
  businessId?: string;
  scope?: string;
  status?: string;
  fromStatus?: string;
  minScore?: number;
  platform?: string;
  query?: string;
  tag?: string;
  limit?: number;
  leadId?: string;
  channel?: string;
  personName?: string;
  username?: string;
  role?: string;
  company?: string;
  companyDomain?: string;
  location?: string;
  email?: string;
  notes?: string;
  tags?: string[];
  postUrl?: string;
  mode?: string;
  note?: string;
  name?: string;
  title?: string;
  instruction?: string;
  leadIds?: string[];
  tone?: string;
  ids?: string[];
  confirm?: boolean;
  channels?: string[];
  pipelineId?: string;
  enabled?: boolean;
  frequency?: string;
  timeOfDay?: string;
  timezone?: string;
  dayOfWeek?: number;
  webhookUrl?: string;
  webhookType?: string;
  defaultMode?: "quick" | "deep";
  destinations?: string[];
};

const leadColumns = {
  id: leads.id,
  businessId: leads.businessId,
  businessName: businesses.name,
  platform: leads.platform,
  personName: leads.personName,
  username: leads.username,
  company: leads.company,
  role: leads.role,
  score: leads.score,
  status: leads.status,
  email: leads.email,
  postUrl: leads.postUrl,
  reason: leads.reason,
  notes: leads.notes,
  tags: leads.tags,
};

type LeadColumnsRow = {
  id: string;
  businessId: string;
  businessName: string | null;
  platform: string;
  personName: string | null;
  username: string | null;
  company: string | null;
  role: string | null;
  score: number;
  status: string;
  email: string | null;
  postUrl: string;
  reason: string | null;
  notes: string | null;
  tags: string[] | null;
};

function toRow(r: LeadColumnsRow): AssistantLeadRow {
  return {
    id: r.id,
    businessId: r.businessId,
    businessName: r.businessName ?? "—",
    platform: r.platform,
    name: r.personName ?? r.username ?? "Unknown",
    username: r.username,
    company: r.company,
    role: r.role,
    score: r.score,
    status: r.status,
    email: r.email,
    postUrl: r.postUrl,
    reason: r.reason,
    notes: r.notes,
    tags: r.tags ?? [],
  };
}

function asStatus(value?: string): LeadStatusValue | null {
  return value && (LEAD_STATUSES as readonly string[]).includes(value) ? (value as LeadStatusValue) : null;
}

function leadFilters(ctx: AssistantToolContext, args: Args) {
  const conditions = [eq(businesses.userId, ctx.userId)];
  if (args.businessId) conditions.push(eq(businesses.id, args.businessId));
  const status = asStatus(args.status);
  if (status) conditions.push(eq(leads.status, status));
  if (typeof args.minScore === "number") conditions.push(gte(leads.score, Math.round(args.minScore)));
  if (args.platform && PLATFORMS.includes(args.platform)) conditions.push(eq(leads.platform, args.platform as LeadPlatform));
  if (args.tag) conditions.push(sql`${leads.tags} @> ${JSON.stringify([args.tag])}::jsonb`);
  const q = args.query?.trim();
  if (q) {
    const like = `%${q}%`;
    conditions.push(or(ilike(leads.personName, like), ilike(leads.username, like), ilike(leads.company, like), ilike(leads.email, like))!);
  }
  return and(...conditions);
}

async function findOwnedLead(ctx: AssistantToolContext, leadId: string): Promise<AssistantLeadRow | null> {
  if (!leadId) return null;
  const [row] = await db
    .select(leadColumns)
    .from(leads)
    .innerJoin(businesses, eq(businesses.id, leads.businessId))
    .where(and(eq(leads.id, leadId), eq(businesses.userId, ctx.userId)))
    .limit(1);
  return row ? toRow(row as LeadColumnsRow) : null;
}

async function leadActivity(leadId: string) {
  const rows = await db
    .select({
      channel: outreachLogs.channel,
      status: outreachLogs.status,
      subject: outreachLogs.subject,
      sentAt: outreachLogs.sentAt,
      createdAt: outreachLogs.createdAt,
    })
    .from(outreachLogs)
    .where(eq(outreachLogs.leadId, leadId))
    .orderBy(desc(outreachLogs.createdAt))
    .limit(20);
  return rows.map((r) => ({ channel: r.channel, status: r.status, subject: r.subject, at: (r.sentAt ?? r.createdAt).toISOString() }));
}

const notFound: AssistantToolResult = {
  result: { error: "Lead not found." },
  blocks: [{ type: "notice", props: { tone: "warn", text: "I couldn't find that lead under your account." } }],
};

const clear = (v?: string) => (typeof v === "string" ? v.trim() || null : undefined);
const asTagList = (v?: string[]) => (Array.isArray(v) ? Array.from(new Set(v.map((t) => String(t).trim()).filter(Boolean))) : undefined);

/** Runs an assistant tool. Never throws for bad input — returns an error payload the model can read. */
export async function runAssistantTool(ctx: AssistantToolContext, name: string, args: Args): Promise<AssistantToolResult> {
  switch (name) {
    case "list_leads": {
      const limit = Math.min(Math.max(1, Math.round(args.limit ?? 25)), 100);
      const where = leadFilters(ctx, args);
      const [rows, [total]] = await Promise.all([
        db.select(leadColumns).from(leads).innerJoin(businesses, eq(businesses.id, leads.businessId)).where(where).orderBy(desc(leads.score), desc(leads.createdAt)).limit(limit),
        db.select({ n: count() }).from(leads).innerJoin(businesses, eq(businesses.id, leads.businessId)).where(where),
      ]);
      const list = (rows as LeadColumnsRow[]).map(toRow);
      return {
        result: { total: total?.n ?? list.length, returned: list.length, leads: list.map((l) => ({ id: l.id, name: l.name, business: l.businessName, platform: l.platform, score: l.score, status: l.status, email: l.email, tags: l.tags })) },
        blocks: [{ type: "lead_table", props: { title: `${total?.n ?? list.length} lead${(total?.n ?? 0) === 1 ? "" : "s"}`, leads: list, total: total?.n ?? list.length } }],
      };
    }

    case "get_lead": {
      const lead = args.leadId ? await findOwnedLead(ctx, args.leadId) : null;
      if (!lead) return notFound;
      const activity = await leadActivity(lead.id);
      return { result: { lead, activity }, blocks: [{ type: "lead_card", props: { lead, activity } }] };
    }

    case "update_lead": {
      const lead = args.leadId ? await findOwnedLead(ctx, args.leadId) : null;
      if (!lead) return notFound;
      const patch: Partial<typeof leads.$inferInsert> = {};
      const fields: [keyof Args, keyof typeof leads.$inferInsert][] = [
        ["personName", "personName"],
        ["username", "username"],
        ["role", "role"],
        ["company", "company"],
        ["companyDomain", "companyDomain"],
        ["location", "location"],
        ["email", "email"],
        ["notes", "notes"],
      ];
      for (const [src, dest] of fields) {
        const v = clear(args[src] as string | undefined);
        if (v !== undefined) (patch as Record<string, unknown>)[dest] = v;
      }
      const status = asStatus(args.status);
      if (status) patch.status = status;
      const tags = asTagList(args.tags);
      if (tags) patch.tags = tags;
      if (!Object.keys(patch).length) return { result: { error: "No fields to update." }, blocks: [] };
      await db.update(leads).set(patch).where(eq(leads.id, lead.id));
      const updated = await findOwnedLead(ctx, lead.id);
      return { result: { ok: true, updated: Object.keys(patch) }, blocks: updated ? [{ type: "lead_card", props: { lead: updated, activity: await leadActivity(updated.id) } }] : [] };
    }

    case "create_lead": {
      const businessId = args.businessId;
      const postUrl = String(args.postUrl ?? "").trim();
      if (!businessId) return { result: { error: "businessId is required." }, blocks: [] };
      if (!postUrl) return { result: { error: "postUrl is required." }, blocks: [] };
      const [biz] = await db.select({ id: businesses.id }).from(businesses).where(and(eq(businesses.id, businessId), eq(businesses.userId, ctx.userId))).limit(1);
      if (!biz) return { result: { error: "Business not found." }, blocks: [{ type: "notice", props: { tone: "warn", text: "That business isn't under your account." } }] };
      const platform = args.platform && PLATFORMS.includes(args.platform) ? (args.platform as LeadPlatform) : ("web" as LeadPlatform);
      try {
        const [row] = await db
          .insert(leads)
          .values({
            businessId,
            postUrl,
            platform,
            personName: clear(args.personName) ?? null,
            username: clear(args.username) ?? null,
            role: clear(args.role) ?? null,
            company: clear(args.company) ?? null,
            companyDomain: clear(args.companyDomain) ?? null,
            location: clear(args.location) ?? null,
            email: clear(args.email) ?? null,
            notes: clear(args.notes) ?? null,
            tags: asTagList(args.tags) ?? [],
            status: "new",
            source: "web",
          })
          .returning({ id: leads.id });
        const created = await findOwnedLead(ctx, row.id);
        return { result: { ok: true, id: row.id, lead: created }, blocks: created ? [{ type: "lead_card", props: { lead: created, activity: [] } }] : [] };
      } catch (err) {
        return { result: { error: `Could not add lead: ${(err as Error).message}` }, blocks: [{ type: "notice", props: { tone: "warn", text: "Could not add that lead (a lead with this source URL may already exist)." } }] };
      }
    }

    case "add_lead_note": {
      const lead = args.leadId ? await findOwnedLead(ctx, args.leadId) : null;
      if (!lead) return notFound;
      const note = String(args.note ?? "").trim();
      if (!note) return { result: { error: "note is required." }, blocks: [] };
      const stamped = `${new Date().toISOString().slice(0, 10)}: ${note}`;
      const next = lead.notes ? `${lead.notes}\n${stamped}` : stamped;
      await db.update(leads).set({ notes: next }).where(eq(leads.id, lead.id));
      const updated = await findOwnedLead(ctx, lead.id);
      return { result: { ok: true, notes: next }, blocks: updated ? [{ type: "lead_card", props: { lead: updated, activity: await leadActivity(updated.id) } }] : [] };
    }

    case "set_lead_tags": {
      const lead = args.leadId ? await findOwnedLead(ctx, args.leadId) : null;
      if (!lead) return notFound;
      const incoming = asTagList(args.tags);
      if (!incoming?.length) return { result: { error: "tags is required." }, blocks: [] };
      const next = args.mode === "add" ? Array.from(new Set([...(lead.tags ?? []), ...incoming])) : incoming;
      await db.update(leads).set({ tags: next }).where(eq(leads.id, lead.id));
      const updated = await findOwnedLead(ctx, lead.id);
      return { result: { ok: true, tags: next }, blocks: updated ? [{ type: "lead_card", props: { lead: updated, activity: await leadActivity(updated.id) } }] : [] };
    }

    case "set_lead_status": {
      const status = asStatus(args.status);
      if (!status) return { result: { error: `Invalid status. Allowed: ${LEAD_STATUSES.join(", ")}` }, blocks: [] };
      const lead = args.leadId ? await findOwnedLead(ctx, args.leadId) : null;
      if (!lead) return notFound;
      await db.update(leads).set({ status }).where(eq(leads.id, lead.id));
      if (status === "contacted") void notifyOwnerContacted(ctx.userId, { name: lead.name, platform: lead.platform, score: lead.score, postUrl: lead.postUrl, email: lead.email }, lead.businessName);
      return { result: { ok: true, leadId: lead.id, status, name: lead.name }, blocks: [{ type: "notice", props: { tone: "success", text: `Updated ${lead.name}'s status to “${status}”.` } }] };
    }

    case "bulk_set_lead_status": {
      const status = asStatus(args.status);
      if (!status) return { result: { error: `Invalid status. Allowed: ${LEAD_STATUSES.join(", ")}` }, blocks: [] };
      const where = leadFilters(ctx, args);
      const rows = await db
        .select({ id: leads.id })
        .from(leads)
        .innerJoin(businesses, eq(businesses.id, leads.businessId))
        .where(where);
      const ids = rows.map((r) => r.id);
      if (!ids.length) return { result: { ok: true, updated: 0 }, blocks: [{ type: "notice", props: { tone: "info", text: "No leads matched those filters." } }] };
      const updated = await db.update(leads).set({ status }).where(inArray(leads.id, ids)).returning({ id: leads.id });
      if (status === "contacted") void notifyOwnerText(ctx.userId, `Set ${updated.length} lead${updated.length === 1 ? "" : "s"} to “contacted”.`);
      return { result: { ok: true, updated: updated.length, status }, blocks: [{ type: "notice", props: { tone: "success", text: `Set ${updated.length} lead${updated.length === 1 ? "" : "s"} to “${status}”.` } }] };
    }

    case "propose_forward_lead_status": {
      const channel = args.channel && (FORWARD_CHANNELS as readonly string[]).includes(args.channel) ? (args.channel as ForwardChannel) : null;
      if (!channel) return { result: { error: `Invalid channel. Allowed: ${FORWARD_CHANNELS.join(", ")}` }, blocks: [] };
      const lead = args.leadId ? await findOwnedLead(ctx, args.leadId) : null;
      if (!lead) return notFound;
      const configured = await channelConfigured(ctx, channel);
      if (!configured) {
        return { result: { error: `No enabled ${channel} integration is configured.`, channel }, blocks: [{ type: "notice", props: { tone: "warn", text: `You haven't connected ${channel} yet — add it in the Marketplace first.` } }] };
      }
      const summary = `Send a record update for “${lead.name}” (${lead.status}, ${lead.score}/100) to your ${channel}.`;
      return {
        result: { proposed: true, channel, leadId: lead.id, note: "A confirmation card was shown. Nothing has been sent — do not claim it was." },
        blocks: [{ type: "confirm_action", props: { action: "forward_lead_status", label: `Send to ${channel}`, summary, params: { leadId: lead.id, channel } } }],
      };
    }

    case "get_latest_updates": {
      const since = new Date(Date.now() - 48 * 3600 * 1000);
      const [newLeads, hotLeads, replies, runs, schedules] = await Promise.all([
        db.select({ n: count() }).from(leads).innerJoin(businesses, eq(businesses.id, leads.businessId)).where(and(eq(businesses.userId, ctx.userId), gte(leads.createdAt, since))),
        db.select({ n: count() }).from(leads).innerJoin(businesses, eq(businesses.id, leads.businessId)).where(and(eq(businesses.userId, ctx.userId), gte(leads.score, 80), eq(leads.status, "new"))),
        db
          .select({ n: count() })
          .from(outreachLogs)
          .innerJoin(leads, eq(leads.id, outreachLogs.leadId))
          .innerJoin(businesses, eq(businesses.id, leads.businessId))
          .where(and(eq(businesses.userId, ctx.userId), eq(outreachLogs.status, "replied"))),
        db
          .select({ status: leadRuns.status, leadsFound: leadRuns.leadsFound, mode: leadRuns.mode, createdAt: leadRuns.createdAt, businessName: businesses.name })
          .from(leadRuns)
          .innerJoin(businesses, eq(businesses.id, leadRuns.businessId))
          .where(eq(businesses.userId, ctx.userId))
          .orderBy(desc(leadRuns.createdAt))
          .limit(6),
        db
          .select({ name: businesses.name, nextRunAt: leadSchedules.nextRunAt, frequency: leadSchedules.frequency })
          .from(leadSchedules)
          .innerJoin(businesses, eq(businesses.id, leadSchedules.businessId))
          .where(and(eq(businesses.userId, ctx.userId), eq(leadSchedules.enabled, true)))
          .orderBy(leadSchedules.nextRunAt)
          .limit(4),
      ]);

      const timeline = runs.map((r) => ({
        at: r.createdAt.toISOString().slice(0, 16).replace("T", " "),
        title: `Search ${r.status}${r.leadsFound ? ` — ${r.leadsFound} lead${r.leadsFound === 1 ? "" : "s"}` : ""}`,
        detail: `${r.businessName ?? "Business"} · ${r.mode}`,
        tone: r.status === "failed" ? ("warn" as const) : r.status === "succeeded" ? ("success" as const) : ("info" as const),
      }));

      const blocks: UiBlock[] = [
        {
          type: "stats",
          props: {
            title: "Last 48 hours",
            items: [
              { label: "New leads", value: String(newLeads[0]?.n ?? 0) },
              { label: "Hot & new", value: String(hotLeads[0]?.n ?? 0), hint: "score ≥ 80" },
              { label: "Replies", value: String(replies[0]?.n ?? 0) },
              { label: "Schedules", value: String(schedules.length) },
            ],
          },
        },
        { type: "timeline", props: { title: "Recent searches", items: timeline.length ? timeline : [{ at: "—", title: "No searches yet", detail: "Ask me to find leads." }] } },
      ];
      if (schedules.length) {
        blocks.push({
          type: "list",
          props: {
            title: "Upcoming schedules",
            items: schedules.map((s) => ({ title: s.name ?? "Business", subtitle: s.frequency ?? "", badge: s.nextRunAt ? new Date(s.nextRunAt).toISOString().slice(0, 16).replace("T", " ") : "" })),
          },
        });
      }
      return {
        result: { newLeads: newLeads[0]?.n ?? 0, hotLeads: hotLeads[0]?.n ?? 0, replies: replies[0]?.n ?? 0, searches: timeline, schedules: schedules.length },
        blocks,
      };
    }

    case "render_create_lead_form": {
      let businessId = args.businessId;
      if (!businessId) {
        const [b] = await db.select({ id: businesses.id }).from(businesses).where(eq(businesses.userId, ctx.userId)).orderBy(desc(businesses.createdAt)).limit(1);
        businessId = b?.id;
      }
      if (!businessId) return { result: { error: "No business found." }, blocks: [{ type: "notice", props: { tone: "warn", text: "Add a business before adding leads." } }] };
      const [owned] = await db.select({ id: businesses.id }).from(businesses).where(and(eq(businesses.id, businessId), eq(businesses.userId, ctx.userId))).limit(1);
      if (!owned) return { result: { error: "Business not found." }, blocks: [] };
      return {
        result: { shown: true },
        blocks: [
          {
            type: "form",
            props: {
              action: "create_lead",
              title: "Add a lead",
              description: "Fill in what you know — only the source URL is required.",
              submitLabel: "Add lead",
              params: { businessId },
              fields: [
                { name: "postUrl", label: "Source URL", placeholder: "https://…", required: true },
                { name: "personName", label: "Contact name" },
                { name: "company", label: "Company" },
                { name: "role", label: "Role" },
                { name: "email", label: "Email", type: "email" },
                { name: "platform", label: "Platform", type: "select", options: [...PLATFORMS] },
                { name: "notes", label: "Notes", type: "textarea" },
              ],
            },
          },
        ],
      };
    }

    case "propose_send_outreach_email": {
      const lead = args.leadId ? await findOwnedLead(ctx, args.leadId) : null;
      if (!lead) return notFound;
      if (!lead.email) return { result: { error: "Lead has no email." }, blocks: [{ type: "notice", props: { tone: "warn", text: `${lead.name} has no verified email to send to.` } }] };
      if (!(await channelConfigured(ctx, "email"))) return { result: { error: "No email provider configured." }, blocks: [{ type: "notice", props: { tone: "warn", text: "Connect Resend or SendGrid in the Marketplace first." } }] };
      return {
        result: { proposed: true, note: "Confirmation card shown; nothing sent yet." },
        blocks: [{ type: "confirm_action", props: { action: "send_outreach_email", label: "Send email", summary: `Send the drafted cold email to ${lead.name} <${lead.email}>.`, params: { leadId: lead.id } } }],
      };
    }

    case "propose_run_follow_ups": {
      const businessId = args.businessId;
      if (!businessId) return { result: { error: "businessId is required." }, blocks: [] };
      const [owned] = await db.select({ id: businesses.id, name: businesses.name }).from(businesses).where(and(eq(businesses.id, businessId), eq(businesses.userId, ctx.userId))).limit(1);
      if (!owned) return { result: { error: "Business not found." }, blocks: [{ type: "notice", props: { tone: "warn", text: "That business isn't under your account." } }] };
      return {
        result: { proposed: true },
        blocks: [{ type: "confirm_action", props: { action: "run_follow_ups", label: "Run follow-ups", summary: `Run the follow-up drip now for ${owned.name} (emails the leads who haven't replied).`, params: { businessId } } }],
      };
    }

    case "start_lead_search": {
      const businessId = args.businessId;
      if (!businessId) return { result: { error: "businessId is required." }, blocks: [] };
      const [owned] = await db.select({ id: businesses.id, name: businesses.name, status: businesses.status }).from(businesses).where(and(eq(businesses.id, businessId), eq(businesses.userId, ctx.userId))).limit(1);
      if (!owned) return { result: { error: "Business not found." }, blocks: [{ type: "notice", props: { tone: "warn", text: "That business isn't under your account." } }] };
      if (owned.status !== "ready") return { result: { error: "Business not ready." }, blocks: [{ type: "notice", props: { tone: "warn", text: "That business is still being analyzed." } }] };
      const mode = args.mode === "deep" ? "deep" : "quick";
      const searchScope = parseSearchScope(args.scope);
      const res = await createLeadRun({ userId: ctx.userId, businessId, mode, searchScope, trigger: "manual" });
      if (res.kind === "quota") return { result: { error: "Daily search limit reached." }, blocks: [{ type: "notice", props: { tone: "warn", text: "You've hit today's search limit. Try again tomorrow or upgrade." } }] };
      if (res.kind === "active") return { result: { existing: true, runId: res.runId }, blocks: [{ type: "notice", props: { tone: "info", text: "A search is already running for this business." } }] };
      if (res.kind !== "created") return { result: { error: "Could not start a search." }, blocks: [{ type: "notice", props: { tone: "warn", text: "Could not start a search for that business." } }] };
      let runner = "local";
      try {
        runner = await startLeadRun(res.runId);
      } catch {
        // startLeadRun marks the run failed and rethrows if it cannot start.
      }
      return { result: { started: true, runId: res.runId, mode, runner }, blocks: [{ type: "notice", props: { tone: "success", text: `Started a ${mode} search for ${owned.name}. New leads will show up shortly.` } }] };
    }

    case "list_businesses": {
      const rows = await db
        .select({ id: businesses.id, name: businesses.name, website: businesses.website, status: businesses.status })
        .from(businesses)
        .where(eq(businesses.userId, ctx.userId))
        .orderBy(desc(businesses.createdAt));
      return { result: { businesses: rows }, blocks: [{ type: "list", props: { title: "Businesses", items: rows.map((b) => ({ title: b.name, subtitle: b.website, badge: b.status })) } }] };
    }

    case "list_pipelines": {
      const conditions = [eq(businesses.userId, ctx.userId)];
      if (args.businessId) conditions.push(eq(businesses.id, args.businessId));
      const rows = await db
        .select({ id: pipelines.id, name: pipelines.name, business: businesses.name, enabled: pipelines.enabled, minScore: pipelines.minScore, mode: pipelines.mode, channels: pipelines.channels })
        .from(pipelines)
        .innerJoin(businesses, eq(businesses.id, pipelines.businessId))
        .where(and(...conditions))
        .orderBy(desc(pipelines.createdAt));
      return {
        result: { pipelines: rows },
        blocks: [{ type: "list", props: { title: "Pipelines", items: rows.map((p) => ({ title: p.name, subtitle: `${p.business ?? ""} · min score ${p.minScore} · ${p.mode}`, badge: p.enabled ? "on" : "off" })) } }],
      };
    }

    case "list_integrations": {
      const rows = await db
        .select({ provider: integrations.provider, category: integrations.category, enabled: integrations.enabled })
        .from(integrations)
        .where(eq(integrations.userId, ctx.userId));
      return {
        result: { integrations: rows },
        blocks: [{ type: "list", props: { title: "Integrations", items: rows.map((i) => ({ title: i.provider, subtitle: i.category, badge: i.enabled ? "connected" : "off" })) } }],
      };
    }

    case "create_automation_rule": {
      const businessId = args.businessId;
      if (!businessId) return { result: { error: "businessId is required." }, blocks: [] };
      const [biz] = await db.select({ id: businesses.id, name: businesses.name }).from(businesses).where(and(eq(businesses.id, businessId), eq(businesses.userId, ctx.userId))).limit(1);
      if (!biz) return { result: { error: "Business not found." }, blocks: [{ type: "notice", props: { tone: "warn", text: "That business isn't under your account." } }] };
      const channels = Array.isArray(args.channels) ? args.channels.map(String).filter((c) => AUTOMATION_CHANNELS.includes(c)) : [];
      if (!channels.length) return { result: { error: "channels is required." }, blocks: [{ type: "notice", props: { tone: "warn", text: "Pick at least one channel: telegram, email, slack, discord, or whatsapp." } }] };
      const minScore = typeof args.minScore === "number" ? Math.max(0, Math.min(100, Math.round(args.minScore))) : 80;
      const mode = args.mode === "autopilot" ? "autopilot" : "human_in_loop";
      const [created] = await db.insert(pipelines).values({ businessId, name: args.name?.trim() || "Assistant rule", enabled: true, minScore, mode, channels }).returning({ id: pipelines.id });
      const rows = await db.select({ id: pipelines.id, name: pipelines.name, enabled: pipelines.enabled, minScore: pipelines.minScore, mode: pipelines.mode, channels: pipelines.channels }).from(pipelines).where(eq(pipelines.businessId, businessId)).orderBy(desc(pipelines.createdAt));
      return {
        result: { ok: true, pipelineId: created.id, minScore, mode, channels },
        blocks: [
          { type: "notice", props: { tone: "success", text: `Rule created for ${biz.name}: on leads scoring ≥ ${minScore}, notify via ${channels.join(", ")}.` } },
          { type: "list", props: { title: "Pipelines", items: rows.map((p) => ({ title: p.name, subtitle: `min score ${p.minScore} · ${p.mode} · ${(p.channels || []).join(", ")}`, badge: p.enabled ? "on" : "off" })) } },
        ],
      };
    }

    case "update_automation_rule": {
      const pipelineId = args.pipelineId;
      if (!pipelineId) return { result: { error: "pipelineId is required." }, blocks: [] };
      const [row] = await db.select({ id: pipelines.id }).from(pipelines).innerJoin(businesses, eq(businesses.id, pipelines.businessId)).where(and(eq(pipelines.id, pipelineId), eq(businesses.userId, ctx.userId))).limit(1);
      if (!row) return { result: { error: "Rule not found." }, blocks: [{ type: "notice", props: { tone: "warn", text: "I couldn't find that rule under your account." } }] };
      const patch: Partial<typeof pipelines.$inferInsert> = {};
      if (args.name?.trim()) patch.name = args.name.trim();
      if (typeof args.minScore === "number") patch.minScore = Math.max(0, Math.min(100, Math.round(args.minScore)));
      if (args.mode === "autopilot" || args.mode === "human_in_loop") patch.mode = args.mode;
      if (Array.isArray(args.channels)) patch.channels = args.channels.map(String).filter((c) => AUTOMATION_CHANNELS.includes(c));
      if (typeof args.enabled === "boolean") patch.enabled = args.enabled;
      if (!Object.keys(patch).length) return { result: { error: "No fields to update." }, blocks: [] };
      await db.update(pipelines).set(patch).where(eq(pipelines.id, pipelineId));
      return { result: { ok: true, updated: Object.keys(patch) }, blocks: [{ type: "notice", props: { tone: "success", text: "Rule updated." } }] };
    }

    case "set_automation_enabled": {
      const pipelineId = args.pipelineId;
      if (!pipelineId) return { result: { error: "pipelineId is required." }, blocks: [] };
      const enabled = args.enabled !== false;
      const [row] = await db.select({ id: pipelines.id }).from(pipelines).innerJoin(businesses, eq(businesses.id, pipelines.businessId)).where(and(eq(pipelines.id, pipelineId), eq(businesses.userId, ctx.userId))).limit(1);
      if (!row) return { result: { error: "Rule not found." }, blocks: [{ type: "notice", props: { tone: "warn", text: "I couldn't find that rule under your account." } }] };
      await db.update(pipelines).set({ enabled }).where(eq(pipelines.id, pipelineId));
      return { result: { ok: true, enabled }, blocks: [{ type: "notice", props: { tone: "success", text: `Rule ${enabled ? "enabled" : "paused"}.` } }] };
    }

    case "create_alert_webhook": {
      const url = String(args.webhookUrl ?? "").trim();
      if (!url || !isSafeWebhookUrl(url)) return { result: { error: "Invalid or restricted webhook URL." }, blocks: [{ type: "notice", props: { tone: "warn", text: "That webhook URL isn't allowed." } }] };
      const type = args.webhookType === "slack" || args.webhookType === "discord" ? args.webhookType : "generic";
      const minScore = typeof args.minScore === "number" ? Math.max(0, Math.min(100, Math.round(args.minScore))) : 80;
      let businessId: string | null = null;
      if (args.businessId) {
        const [b] = await db.select({ id: businesses.id }).from(businesses).where(and(eq(businesses.id, args.businessId), eq(businesses.userId, ctx.userId))).limit(1);
        if (!b) return { result: { error: "Business not found." }, blocks: [{ type: "notice", props: { tone: "warn", text: "That business isn't under your account." } }] };
        businessId = b.id;
      }
      const [created] = await db.insert(leadAlerts).values({ userId: ctx.userId, businessId, webhookUrl: url, webhookType: type, minScore, notifyOnEmailFound: true, enabled: true }).returning({ id: leadAlerts.id });
      return { result: { ok: true, id: created.id, type, minScore, businessId }, blocks: [{ type: "notice", props: { tone: "success", text: `Webhook alert added (${type}, score ≥ ${minScore}).` } }] };
    }

    case "create_schedule": {
      const parsed = scheduleSchema.safeParse({
        businessId: args.businessId,
        mode: args.mode === "deep" ? "deep" : "quick",
        frequency: args.frequency,
        timeOfDay: args.timeOfDay,
        dayOfWeek: typeof args.dayOfWeek === "number" ? args.dayOfWeek : null,
        timezone: args.timezone,
      });
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? "Invalid schedule.";
        return { result: { error: msg }, blocks: [{ type: "notice", props: { tone: "warn", text: msg } }] };
      }
      try {
        await createSchedule(ctx.userId, parsed.data);
        return { result: { ok: true }, blocks: [{ type: "notice", props: { tone: "success", text: `Scheduled a ${parsed.data.frequency} ${parsed.data.mode} search at ${parsed.data.timeOfDay} (${parsed.data.timezone}).` } }] };
      } catch (err) {
        const msg = (err as Error).message || "Could not create the schedule.";
        return { result: { error: msg }, blocks: [{ type: "notice", props: { tone: "warn", text: msg } }] };
      }
    }

    case "computer_status": {
      if (!computersConfigured()) return { result: { error: "Cloud computer not configured." }, blocks: [{ type: "notice", props: { tone: "warn", text: "The cloud computer service isn't configured on this deployment." } }] };
      const row = await refreshComputerState(ctx.userId);
      const platforms = await connectedPlatforms(ctx.userId);
      const blocks: UiBlock[] = [
        {
          type: "stats",
          props: {
            title: "Cloud Computer",
            items: [
              { label: "State", value: row?.state ?? "not started" },
              { label: "Socials", value: String(platforms.length), hint: platforms.join(", ") || "none connected" },
            ],
          },
        },
      ];
      if (row?.state === "running") blocks.push({ type: "preview", props: { title: "Live screen", label: "Open preview", url: await getPreviewUrl(row.computerId, false).catch(() => ""), hint: "Watch or take over the computer." } });
      else blocks.push({ type: "notice", props: { tone: "info", text: "The computer is stopped — ask me to start it before a deep task." } });
      return { result: { state: row?.state ?? "stopped", platforms }, blocks };
    }

    case "computer_start": {
      if (!computersConfigured()) return { result: { error: "Cloud computer not configured." }, blocks: [{ type: "notice", props: { tone: "warn", text: "The cloud computer service isn't configured." } }] };
      try {
        const info = await startUserComputer(ctx.userId);
        const url = await getPreviewUrl(info.id, false).catch(() => null);
        const blocks: UiBlock[] = [{ type: "notice", props: { tone: "success", text: `Cloud Computer is ${info.state}.` } }];
        if (url) blocks.push({ type: "preview", props: { title: "Cloud Computer", label: "Open live screen", url, hint: "Sign in to X, LinkedIn, etc. Your logins persist between runs." } });
        return { result: { id: info.id, state: info.state, previewUrl: url }, blocks };
      } catch (err) {
        const msg = (err as Error).message || "Could not start the computer.";
        return { result: { error: msg }, blocks: [{ type: "notice", props: { tone: "warn", text: msg } }] };
      }
    }

    case "computer_preview": {
      if (!computersConfigured()) return { result: { error: "Cloud computer not configured." }, blocks: [{ type: "notice", props: { tone: "warn", text: "The cloud computer service isn't configured." } }] };
      const row = (await getRunningComputer(ctx.userId)) ?? (await getComputerRow(ctx.userId));
      if (!row) return { result: { error: "No computer yet." }, blocks: [{ type: "notice", props: { tone: "info", text: "No computer has been started yet — ask me to start one." } }] };
      const url = await getPreviewUrl(row.computerId, true).catch(() => null);
      const blocks: UiBlock[] = url
        ? [{ type: "preview", props: { title: "Cloud Computer", label: "Open live screen", url, hint: `State: ${row.state}` } }]
        : [{ type: "notice", props: { tone: "warn", text: "The computer isn't running right now. Ask me to start it." } }];
      return { result: { state: row.state, previewUrl: url }, blocks };
    }

    case "computer_screenshot": {
      if (!computersConfigured()) return { result: { error: "Cloud computer not configured." }, blocks: [{ type: "notice", props: { tone: "warn", text: "The cloud computer service isn't configured." } }] };
      const row = (await getRunningComputer(ctx.userId)) ?? (await getComputerRow(ctx.userId));
      if (!row || row.state !== "running") return { result: { error: "Computer not running." }, blocks: [{ type: "notice", props: { tone: "warn", text: "Start the computer first, then ask for a screenshot." } }] };
      try {
        const shot = await screenshot(row.computerId);
        return { result: { ok: true }, blocks: [{ type: "image", props: { dataUrl: `data:${shot.mime};base64,${shot.image}`, alt: "Cloud computer screen" } }] };
      } catch (err) {
        const msg = (err as Error).message || "Could not take a screenshot.";
        return { result: { error: msg }, blocks: [{ type: "notice", props: { tone: "warn", text: msg } }] };
      }
    }

    case "computer_stop": {
      if (!computersConfigured()) return { result: { error: "Cloud computer not configured." }, blocks: [{ type: "notice", props: { tone: "warn", text: "The cloud computer service isn't configured." } }] };
      await stopUserComputer(ctx.userId).catch(() => {});
      return { result: { ok: true }, blocks: [{ type: "notice", props: { tone: "success", text: "Cloud Computer stopped. Your sign-ins are kept." } }] };
    }

    case "start_background_task": {
      const title = String(args.title ?? "").trim();
      const instruction = String(args.instruction ?? "").trim();
      if (!title || !instruction) {
        return { result: { error: "title and instruction are required." }, blocks: [{ type: "notice", props: { tone: "warn", text: "I need a title and instruction to start a task." } }] };
      }
      let businessId: string | null = null;
      if (args.businessId) {
        const [b] = await db.select({ id: businesses.id }).from(businesses).where(and(eq(businesses.id, args.businessId), eq(businesses.userId, ctx.userId))).limit(1);
        if (!b) return { result: { error: "Business not found." }, blocks: [{ type: "notice", props: { tone: "warn", text: "That business isn't under your account." } }] };
        businessId = b.id;
      }
      const task = await createTask({ userId: ctx.userId, businessId, title, instruction, mode: args.mode });
      const runner = await dispatchAgentTask(task.id);
      return {
        result: { ok: true, taskId: task.id, runner },
        blocks: [{ type: "task", props: { id: task.id, title: task.title, status: task.status, mode: task.mode, progress: 0, turns: 0, stepBudget: task.stepBudget, result: null, error: null } }],
      };
    }

    case "draft_x_outreach": {
      if (args.businessId) {
        const [b] = await db.select({ id: businesses.id }).from(businesses).where(and(eq(businesses.id, args.businessId), eq(businesses.userId, ctx.userId))).limit(1);
        if (!b) return { result: { error: "Business not found." }, blocks: [{ type: "notice", props: { tone: "warn", text: "That business isn't under your account." } }] };
      }
      const { drafted, skipped, alreadyQueued, businessName } = await draftOutreachForLeads(ctx.userId, {
        businessId: args.businessId,
        leadIds: args.leadIds,
        minScore: args.minScore,
        limit: args.limit,
        tone: args.tone,
      });

      if (!drafted.length) {
        return {
          result: { ok: true, drafted: 0, alreadyQueued },
          blocks: [
            {
              type: "notice",
              props: {
                tone: "info",
                text: alreadyQueued
                  ? "Every matching X lead is already in the outreach queue."
                  : "I couldn't write DMs just now. Make sure you have X leads with a handle, then try again.",
              },
            },
          ],
        };
      }

      const who = businessName && businessName !== "our company" ? `${businessName}'s X leads` : "your X leads";
      return {
        result: { ok: true, drafted: drafted.length, skipped, alreadyQueued },
        blocks: [
          {
            type: "notice",
            props: {
              tone: "success",
              text: `Drafted ${drafted.length} DM${drafted.length === 1 ? "" : "s"} for ${who}. Nothing is sent yet — review and approve them on the Outreach page.`,
            },
          },
          { type: "outreach", props: { items: drafted.map((i) => ({ id: i.id, name: i.targetName ?? i.targetHandle, handle: i.targetHandle, message: i.message, status: i.status })), total: drafted.length, drafts: drafted.length } },
        ],
      };
    }

    case "approve_x_outreach": {
      if (args.confirm !== true) {
        return { result: { error: "The user must confirm before DMs are sent." }, blocks: [{ type: "notice", props: { tone: "warn", text: "I need your explicit confirmation before sending any DM." } }] };
      }
      const ids = Array.isArray(args.ids) ? args.ids.filter((id) => typeof id === "string") : undefined;
      // Drafts written in this same turn must be reviewed first: only older drafts can be approved.
      const approved = await approveMany(ctx.userId, ids, { createdBefore: new Date(Date.now() - 30_000) });
      if (!approved) {
        return { result: { ok: true, approved: 0 }, blocks: [{ type: "notice", props: { tone: "info", text: "There's nothing ready to send yet. If I just drafted them, open the Outreach page to review and approve them." } }] };
      }
      if (!(await hasSending(ctx.userId))) {
        const next = await nextQueued(ctx.userId);
        if (next) await dispatchOutreachSend(next.id);
      }
      const items = await listOutreach(ctx.userId, { limit: 40 });
      return {
        result: { ok: true, approved },
        blocks: [
          { type: "notice", props: { tone: "success", text: `Approved ${approved} DM${approved === 1 ? "" : "s"}. They send one at a time from your X account; you can watch progress on the Outreach page.` } },
          { type: "outreach", props: { items: items.slice(0, 12).map((i) => ({ id: i.id, name: i.targetName ?? i.targetHandle, handle: i.targetHandle, message: i.message, status: i.status })), total: items.length } },
        ],
      };
    }

    case "get_dashboard_overview": {
      const [biz] = await db
        .select({ id: businesses.id, name: businesses.name })
        .from(businesses)
        .where(args.businessId ? and(eq(businesses.id, args.businessId), eq(businesses.userId, ctx.userId)) : eq(businesses.userId, ctx.userId))
        .limit(1);
      if (!biz) {
        return {
          result: { error: "No business found yet." },
          blocks: [{ type: "action_links", props: { title: "Get started", description: "Add a business on your dashboard first.", links: [{ label: "Open Dashboard", href: "/dashboard" }] } }],
        };
      }
      const dash = await getDashboardData(biz.id);
      return {
        result: { business: biz.name, stats: dash.stats, perDay: dash.perDay, perPlatform: dash.perPlatform },
        blocks: [
          {
            type: "stats",
            props: {
              title: `${biz.name} · Dashboard Overview`,
              items: [
                { label: "Leads found", value: String(dash.stats.leadsFound) },
                { label: "Hot leads (≥80)", value: String(dash.stats.hotLeads) },
                { label: "Emails found", value: String(dash.stats.emailsFound) },
                { label: "Contacted", value: String(dash.stats.contacted) },
              ],
            },
          },
          ...(dash.perDay.length
            ? [{ type: "bar_chart" as const, props: { title: "Leads this week", data: dash.perDay.map((d) => ({ label: d.label, value: d.leads })) } }]
            : []),
        ],
      };
    }

    case "open_lead_generator": {
      const [biz] = await db
        .select({ id: businesses.id, name: businesses.name })
        .from(businesses)
        .where(args.businessId ? and(eq(businesses.id, args.businessId), eq(businesses.userId, ctx.userId)) : eq(businesses.userId, ctx.userId))
        .limit(1);
      if (!biz) {
        return {
          result: { error: "No business found." },
          blocks: [{ type: "action_links", props: { title: "Add a business first", links: [{ label: "Open Dashboard", href: "/dashboard" }] } }],
        };
      }
      return {
        result: { ok: true, businessId: biz.id, businessName: biz.name },
        blocks: [
          {
            type: "lead_run_launcher",
            props: {
              businessId: biz.id,
              businessName: biz.name,
              defaultMode: args.defaultMode === "deep" ? "deep" : "quick",
            },
          },
        ],
      };
    }

    case "export_leads": {
      const where = leadFilters(ctx, args);
      const rows = await db
        .select(leadColumns)
        .from(leads)
        .innerJoin(businesses, eq(businesses.id, leads.businessId))
        .where(where)
        .orderBy(desc(leads.score), desc(leads.createdAt))
        .limit(200);
      const mapped = rows.map((r) => toRow(r as LeadColumnsRow));
      if (!mapped.length) {
        return {
          result: { total: 0 },
          blocks: [{ type: "notice", props: { tone: "info", text: "No matching leads to export yet. Try running a lead scan first!" } }],
        };
      }
      const businessName = mapped[0]?.businessName || "Velosig";
      return {
        result: { ok: true, total: mapped.length, businessName },
        blocks: [
          {
            type: "export_leads",
            props: {
              businessId: mapped[0].businessId,
              businessName,
              total: mapped.length,
              leads: mapped,
            },
          },
        ],
      };
    }

    case "get_billing_usage": {
      const usage = await getUsage(ctx.userId);
      const planLabel = usage.plan === "pro" ? "Pro" : "Free";
      return {
        result: { plan: planLabel, used: usage.runsUsed, limit: usage.runsLimit, remaining: usage.runsRemaining },
        blocks: [
          {
            type: "stats",
            props: {
              title: "Plan & Daily Usage",
              items: [
                { label: "Current Plan", value: planLabel },
                { label: "Searches Today", value: `${usage.runsUsed} / ${usage.runsLimit}` },
                { label: "Remaining", value: String(usage.runsRemaining) },
              ],
            },
          },
          {
            type: "action_links",
            props: {
              links: [{ label: "Manage Plan & Billing", href: "/billing" }],
            },
          },
        ],
      };
    }

    case "list_marketplace_integrations": {
      const rows = await db
        .select({ provider: integrations.provider, category: integrations.category, enabled: integrations.enabled })
        .from(integrations)
        .where(eq(integrations.userId, ctx.userId));
      return {
        result: { total: rows.length, connected: rows },
        blocks: [
          {
            type: "list",
            props: {
              title: rows.length ? "Connected Integrations" : "No integrations connected yet",
              items: rows.length
                ? rows.map((r) => ({ title: r.provider, subtitle: r.category, badge: r.enabled ? "Active" : "Paused" }))
                : [{ title: "Connect Slack, Telegram, Resend, or BYOK Email Finders", subtitle: "Hunter.io, Prospeo, Apollo.io, Snov.io" }],
            },
          },
          {
            type: "action_links",
            props: {
              links: [{ label: "Open Marketplace", href: "/marketplace" }],
            },
          },
        ],
      };
    }

    case "navigate_to": {
      const PAGE_META: Record<string, { label: string; href: string }> = {
        dashboard: { label: "Dashboard Overview", href: "/dashboard" },
        leads: { label: "All Leads", href: "/leads" },
        marketplace: { label: "Integrations Marketplace", href: "/marketplace" },
        alerts: { label: "Real-Time Alerts", href: "/alerts" },
        pipelines: { label: "Automation Pipelines", href: "/pipelines" },
        schedules: { label: "Recurring Schedules", href: "/schedules" },
        billing: { label: "Plans & Billing", href: "/billing" },
        connect: { label: "Connect Socials", href: "/connect" },
      };
      const dests = (Array.isArray(args.destinations) ? args.destinations : ["dashboard"])
        .map((d) => PAGE_META[d])
        .filter(Boolean);
      return {
        result: { ok: true, links: dests },
        blocks: [
          {
            type: "action_links",
            props: {
              title: args.title || "Jump straight to",
              links: dests,
            },
          },
        ],
      };
    }

    default:
      return { result: { error: `Unknown tool: ${name}` }, blocks: [] };
  }
}

async function channelConfigured(ctx: AssistantToolContext, channel: ForwardChannel): Promise<boolean> {
  const rows = await db
    .select({ provider: integrations.provider })
    .from(integrations)
    .where(and(eq(integrations.userId, ctx.userId), eq(integrations.enabled, true)));
  if (channel === "email") return rows.some((r) => r.provider === "resend" || r.provider === "sendgrid");
  return rows.some((r) => r.provider === channel);
}
