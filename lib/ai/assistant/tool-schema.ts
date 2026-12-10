/**
 * The assistant's tool schemas — pure data, no runtime dependencies.
 *
 * They live in their own module so the Marketplace connection test can send the *exact* request
 * the assistant sends. The test used to send a single tiny schema while the assistant sent all 36
 * tools, so a model that could not hold the assistant's real prompt still passed "Test Connection"
 * and then failed on every chat turn.
 */
import type { ChatCompletionFunctionTool } from "openai/resources/chat/completions";
import { FORWARD_CHANNELS, LEAD_STATUSES } from "@/lib/ai/assistant/types";
import { SEARCH_SCOPE_VALUES } from "@/lib/search-scope";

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
      name: "propose_send_custom_email",
      description:
        "Propose sending a custom email (e.g., a lead summary to the user themselves, or a custom email to a specified recipient) via the user's connected email provider (Resend or SendGrid). Shows a confirmation card; sends nothing until the user clicks.",
      parameters: {
        type: "object",
        properties: {
          to: str("Recipient email address. Omit to send to the signed-in user's own email."),
          subject: str("Email subject line"),
          body: str("Plain-text email body"),
        },
        required: ["subject", "body"],
      },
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
