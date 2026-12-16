import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const userPlan = pgEnum("user_plan", ["free", "pro"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  // Id of the user in CloudHike Auth — links our row to the auth account.
  authId: text("auth_id").notNull().unique(),
  name: text("name"),
  email: text("email").notNull().unique(),
  image: text("image"),
  // "email" for email/password sign-up, "google" for Google sign-in.
  provider: text("provider").notNull().default("email"),
  plan: userPlan("plan").notNull().default("free"),
  planUpdatedAt: timestamp("plan_updated_at").defaultNow().notNull(),
  // Trial support: 7-day Pro trial granted by admin
  planTrialUntil: timestamp("plan_trial_until"),
  trialGrantedBy: integer("trial_granted_by").references((): AnyPgColumn => users.id),
  // User preferences (JSON for flexibility)
  preferences: jsonb("preferences").$type<Record<string, unknown>>().notNull().default({}),
  // BYOK API keys (encrypted)
  apiKeys: jsonb("api_keys").$type<Record<string, string>>().notNull().default({}),
  // Connected social accounts
  connectedAccounts: jsonb("connected_accounts").$type<Record<string, { handle: string; accessToken?: string }>>().notNull().default({}),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  lastSignInAt: timestamp("last_sign_in_at").defaultNow().notNull(),
});

export const posts = pgTable("posts", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content"),
  authorId: integer("author_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const businessStatus = pgEnum("business_status", ["pending", "scanning", "ready", "failed"]);
export const productType = pgEnum("product_type", ["SaaS", "ecommerce", "agency", "app", "other"]);

export type PricingInfo = { model: string; plans: { name: string; price: string }[] };
export type IdealCustomerProfile = {
  roles: string[];
  companySize: string;
  industries: string[];
  painPoints: string[];
};
export type SocialLinks = { x: string | null; linkedin: string | null; instagram: string | null };
export type CompetitorMonitor = {
  id: string;
  name: string;
  platform: "linkedin" | "x" | "reddit";
  url: string;
  enabled: boolean;
};
export type CrawledPage = { url: string; title: string; text: string };

export const businesses = pgTable(
  "businesses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Nullable for now — will become required once every business is tied to an account.
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
    status: businessStatus("status").notNull().default("pending"),

    // What the user typed
    name: text("name").notNull(),
    website: text("website").notNull(),
    description: text("description"),

    // What the agent extracted
    tagline: text("tagline"),
    summary: text("summary"),
    industry: text("industry"),
    productType: productType("product_type"),
    features: text("features").array().notNull().default(sql`'{}'::text[]`),
    pricing: jsonb("pricing").$type<PricingInfo>(),
    targetAudience: text("target_audience").array().notNull().default(sql`'{}'::text[]`),
    idealCustomerProfile: jsonb("ideal_customer_profile").$type<IdealCustomerProfile>(),
    keywords: text("keywords").array().notNull().default(sql`'{}'::text[]`),
    competitors: text("competitors").array().notNull().default(sql`'{}'::text[]`),
    competitorMonitors: jsonb("competitor_monitors").$type<CompetitorMonitor[]>().notNull().default([]),
    socialLinks: jsonb("social_links").$type<SocialLinks>(),
    logoUrl: text("logo_url"),
    faviconUrl: text("favicon_url"),
    // Business-specific settings (branding, team, etc.)
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),

    rawPages: jsonb("raw_pages").$type<CrawledPage[]>().notNull().default([]),
    error: text("error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex("businesses_user_website_unique").on(t.userId, t.website)]
);

export const businessMemberRole = pgEnum("business_member_role", ["owner", "admin", "member"]);

export const businessMembers = pgTable(
  "business_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: businessMemberRole("role").notNull().default("member"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("business_members_business_user_unique").on(t.businessId, t.userId),
    index("business_members_user_idx").on(t.userId),
  ]
);

/* ---------- Lead generation ---------- */

export const leadRunner = pgEnum("lead_runner", ["local", "cloudhike", "appwrite"]);
export const leadRunStatus = pgEnum("lead_run_status", ["queued", "running", "succeeded", "failed"]);
export const leadPlatform = pgEnum("lead_platform", [
  "reddit",
  "hackernews",
  "bluesky",
  "github",
  "x",
  "linkedin",
  "web",
  "instagram",
  "facebook",
]);
// "quick" = free public-web agent only; "deep" = web phase + cloud computer phase in one run.
export const leadRunMode = pgEnum("lead_run_mode", ["quick", "deep", "reach"]);
export const humanAction = pgEnum("human_action", ["login", "captcha", "verification", "other"]);
// Which agent found the lead: the public-web agent or the cloud-computer agent.
export const leadSource = pgEnum("lead_source", ["web", "computer"]);
export const leadStatus = pgEnum("lead_status", ["new", "contacted", "replied", "ignored"]);
export const emailSource = pgEnum("email_source", ["post", "website", "hunter"]);

export type LeadQuery = { query: string; platform: "reddit" | "hackernews" | "bluesky" | "github" | "web"; site?: string | null };
export type LeadDrafts = {
  replyComment: string;
  directMessage: string;
  coldEmail: { subject: string; body: string } | null;
  /** Phase 2: community safety fields */
  safetyTip?: string | null;
  bansLinks?: boolean;
  bansPromotion?: boolean;
  /** Phase 4: B2B de-anonymization trail */
  deanonTrail?: string | null;
};

export type ContactEvidence = {
  url: string;
  platform: string;
  title: string;
  excerpt: string;
  retrievedAt: string;
};

export type ContactEnrichment = {
  status: "complete" | "needs_review" | "not_found";
  provider: "agent-reach" | "native" | "hunter" | "prospeo" | "apollo" | "snov" | null;
  confidence: number;
  identity: {
    personName: string | null;
    role: string | null;
    company: string | null;
    companyDomain: string | null;
  };
  email: {
    value: string;
    source: string;
    confidence: number;
    verificationStatus: "observed" | "provider_match" | "domain_verified" | "unverified";
  } | null;
  phone: {
    value: string;
    type: "business" | "mobile" | "unknown";
    source: string;
    confidence: number;
    verificationStatus: "provider_match" | "unverified";
  } | null;
  evidence: ContactEvidence[];
  retrievedAt: string;
  expiresAt: string;
};

export const leadRunTrigger = pgEnum("lead_run_trigger", ["manual", "schedule"]);
export const searchScope = pgEnum("search_scope", ["all", "individual", "company", "enterprise"]);
export const leadScheduleFrequency = pgEnum("lead_schedule_frequency", ["daily", "weekdays", "weekly"]);
export const leadScheduleStatus = pgEnum("lead_schedule_status", ["started", "skipped_quota", "skipped_active", "failed"]);

export const leadSchedules = pgTable(
  "lead_schedules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
    mode: leadRunMode("mode").notNull(),
    searchScope: searchScope("search_scope").notNull().default("all"),
    frequency: leadScheduleFrequency("frequency").notNull(),
    timeOfDay: text("time_of_day").notNull(),
    dayOfWeek: integer("day_of_week"),
    timezone: text("timezone").notNull(),
    cron: text("cron").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    cloudhikeScheduleId: text("cloudhike_schedule_id"),
    lastRunAt: timestamp("last_run_at"),
    lastRunId: uuid("last_run_id").references((): AnyPgColumn => leadRuns.id, { onDelete: "set null" }),
    lastStatus: leadScheduleStatus("last_status"),
    lastMessage: text("last_message"),
    nextRunAt: timestamp("next_run_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("lead_schedules_business_cron_unique").on(t.businessId, t.cron),
    index("lead_schedules_user_idx").on(t.userId),
  ]
);

// Keep provider delivery IDs even after the corresponding lead run finishes or fails.
export const leadScheduleDeliveries = pgTable(
  "lead_schedule_deliveries",
  {
    id: text("id").primaryKey(),
    scheduleId: uuid("schedule_id").notNull().references(() => leadSchedules.id, { onDelete: "cascade" }),
    receivedAt: timestamp("received_at").defaultNow().notNull(),
  },
  (t) => [index("lead_schedule_deliveries_schedule_time_idx").on(t.scheduleId, t.receivedAt)]
);

export const leadRuns = pgTable(
  "lead_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    // Historic runs for ownerless businesses have no user to backfill.
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
    trigger: leadRunTrigger("trigger").notNull().default("manual"),
    scheduleId: uuid("schedule_id").references(() => leadSchedules.id, { onDelete: "set null" }),
    leadCap: integer("lead_cap"),
    runner: leadRunner("runner").notNull().default("local"),
    jobRunId: text("job_run_id"),
    status: leadRunStatus("status").notNull().default("queued"),
    currentStep: text("current_step"),
    // Latest short agent thought shown in the UI (max 120 chars).
    thinking: text("thinking"),
    progress: integer("progress").notNull().default(0),
    sources: text("sources").array().notNull().default(sql`'{}'::text[]`),
    queries: jsonb("queries").$type<LeadQuery[]>().notNull().default([]),
    leadsFound: integer("leads_found").notNull().default(0),
    hotLeads: integer("hot_leads").notNull().default(0),
    emailsFound: integer("emails_found").notNull().default(0),
    mode: leadRunMode("mode").notNull().default("quick"),
    searchScope: searchScope("search_scope").notNull().default("all"),
    // Human-in-the-loop: the computer agent hit a login wall / CAPTCHA / 2FA and is waiting.
    needsHuman: boolean("needs_human").notNull().default(false),
    humanReason: text("human_reason"),
    humanAction: humanAction("human_action"),
    // CloudHike computer id used by the deep phase (set when phase 2 starts). Never sent to the browser.
    computerId: text("computer_id"),
    turns: integer("turns").notNull().default(0),
    // Set by "Stop agent"; the computer agent finishes cleanly on its next turn.
    stopRequested: boolean("stop_requested").notNull().default(false),
    // Non-error hint shown when the run ends, e.g. "Connect a social account for deeper results".
    notice: text("notice"),
    error: text("error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    startedAt: timestamp("started_at"),
    finishedAt: timestamp("finished_at"),
  },
  (t) => [
    index("lead_runs_business_created_idx").on(t.businessId, t.createdAt),
    index("lead_runs_user_created_idx").on(t.userId, t.createdAt),
  ]
);

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    runId: uuid("run_id").references(() => leadRuns.id, { onDelete: "set null" }),
    platform: leadPlatform("platform").notNull(),
    personName: text("person_name"),
    username: text("username"),
    profileUrl: text("profile_url"),
    // Public avatar/post-media URLs captured from source APIs or the page DOM
    // (never LLM-invented). Null when the platform exposes none (e.g. HN).
    authorImageUrl: text("author_image_url"),
    postImageUrl: text("post_image_url"),
    role: text("role"),
    company: text("company"),
    companyDomain: text("company_domain"),
    location: text("location"),
    email: text("email"),
    emailSource: emailSource("email_source"),
    // 0-100
    emailConfidence: integer("email_confidence"),
    contactEnrichment: jsonb("contact_enrichment").$type<ContactEnrichment>(),
    postUrl: text("post_url").notNull(),
    postExcerpt: text("post_excerpt"),
    postedAt: timestamp("posted_at"),
    intentScore: integer("intent_score").notNull().default(0),
    fitScore: integer("fit_score").notNull().default(0),
    score: integer("score").notNull().default(0),
    reason: text("reason"),
    status: leadStatus("status").notNull().default("new"),
    searchScope: searchScope("search_scope").notNull().default("all"),
    drafts: jsonb("drafts").$type<LeadDrafts>(),
    source: leadSource("source").notNull().default("web"),
    // Short note on what the computer agent saw on screen (no image binaries are stored).
    screenshotNote: text("screenshot_note"),
    // Free-form note a human/agent keeps on the lead (record maintenance).
    notes: text("notes"),
    // Lightweight labels for grouping/filtering leads.
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("leads_business_post_url_unique").on(t.businessId, t.postUrl),
    index("leads_business_created_idx").on(t.businessId, t.createdAt),
    index("leads_business_scope_idx").on(t.businessId, t.searchScope),
  ]
);

/* ---------- Cloud computer + social connections ---------- */

export const computers = pgTable("computers", {
  id: serial("id").primaryKey(),
  // One computer per user — never shared (it holds that user's browser sign-ins).
  userId: integer("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  computerId: text("computer_id").notNull(),
  // creating | running | stopping | stopped | archived | error (last seen)
  state: text("state").notNull().default("creating"),
  lastUsedAt: timestamp("last_used_at").defaultNow().notNull(),
  // Heartbeat from the Connect page; a finished deep run won't stop the computer while it's being viewed.
  lastViewedAt: timestamp("last_viewed_at"),
});

export const socialPlatform = pgEnum("social_platform", ["x", "linkedin", "instagram", "reddit", "facebook"]);
export const socialStatus = pgEnum("social_status", ["not_connected", "connecting", "connected", "expired"]);

// Only records the status — the session itself lives in the computer's Chrome profile.
export const socialConnections = pgTable(
  "social_connections",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    platform: socialPlatform("platform").notNull(),
    status: socialStatus("status").notNull().default("not_connected"),
    accountHandle: text("account_handle"),
    lastVerifiedAt: timestamp("last_verified_at"),
  },
  (t) => [uniqueIndex("social_connections_user_platform_unique").on(t.userId, t.platform)]
);

/* ---------- Speed-to-Lead Alerting (Phase 1) ---------- */

export const webhookType = pgEnum("webhook_type", ["slack", "discord", "generic"]);

export const leadAlerts = pgTable(
  "lead_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "cascade" }),
    webhookUrl: text("webhook_url").notNull(),
    webhookType: webhookType("webhook_type").notNull().default("generic"),
    // Minimum intent or overall score to trigger alert (default 80 = Hot Lead)
    minScore: integer("min_score").notNull().default(80),
    // Alert immediately when a verified email is discovered even if score < minScore
    notifyOnEmailFound: boolean("notify_on_email_found").notNull().default(true),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("lead_alerts_user_idx").on(t.userId),
    index("lead_alerts_business_idx").on(t.businessId),
  ]
);

/* ---------- Marketplace Integrations, Pipelines & Outreach ---------- */

export const integrations = pgTable(
  "integrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(), // 'slack', 'discord', 'telegram', 'google', 'smtp', 'smartlead', 'instantly'
    category: text("category").notNull(), // 'alerts', 'inbox', 'crm', 'social'
    enabled: boolean("enabled").notNull().default(true),
    config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("integrations_user_idx").on(t.userId),
    index("integrations_provider_idx").on(t.provider),
  ]
);

export const pipelines = pgTable(
  "pipelines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    minScore: integer("min_score").notNull().default(80),
    mode: text("mode").notNull().default("human_in_loop"), // 'human_in_loop' | 'autopilot'
    channels: jsonb("channels").$type<string[]>().notNull().default([]), // ['slack', 'telegram', 'email', 'social_dm']
    emailSubjectTemplate: text("email_subject_template"),
    emailBodyTemplate: text("email_body_template"),
    followUpEnabled: boolean("follow_up_enabled").notNull().default(false),
    followUpDelayDays: integer("follow_up_delay_days").notNull().default(3),
    followUpSubjectTemplate: text("follow_up_subject_template"),
    followUpBodyTemplate: text("follow_up_body_template"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("pipelines_business_idx").on(t.businessId),
  ]
);

export const outreachLogs = pgTable(
  "outreach_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    pipelineId: uuid("pipeline_id").references(() => pipelines.id, { onDelete: "set null" }),
    channel: text("channel").notNull(), // 'email', 'reddit_comment', 'x_dm', 'smartlead', 'instantly'
    status: text("status").notNull().default("drafted"), // 'drafted', 'approved', 'sent', 'opened', 'replied', 'failed'
    step: integer("step").notNull().default(1),
    subject: text("subject"),
    body: text("body"),
    recipient: text("recipient"),
    remoteMessageId: text("remote_message_id"),
    sentAt: timestamp("sent_at"),
    repliedAt: timestamp("replied_at"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("outreach_logs_lead_idx").on(t.leadId),
    index("outreach_logs_status_idx").on(t.status),
  ]
);

/* ---------- Assistant (chat co-pilot for leads) ---------- */

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("New chat"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("conversations_user_idx").on(t.userId)]
);

export const assistantMessages = pgTable(
  "assistant_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // 'user' | 'assistant'
    content: text("content").notNull().default(""),
    // Generative-UI blocks rendered by the client (validated against a fixed registry).
    blocks: jsonb("blocks").$type<unknown[]>().notNull().default([]),
    toolCalls: jsonb("tool_calls").$type<unknown>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("assistant_messages_conversation_idx").on(t.conversationId)]
);

export type Conversation = typeof conversations.$inferSelect;
export type AssistantMessage = typeof assistantMessages.$inferSelect;

/* ---------- Background agent tasks ---------- */

export const agentTaskStatus = pgEnum("agent_task_status", ["queued", "running", "waiting_human", "succeeded", "failed", "cancelled"]);

export const agentTasks = pgTable(
  "agent_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    instruction: text("instruction").notNull(),
    status: agentTaskStatus("status").notNull().default("queued"),
    // 'autopilot' = the agent may send without asking; 'approve' = it pauses for confirmation.
    mode: text("mode").notNull().default("autopilot"),
    progress: integer("progress").notNull().default(0),
    turns: integer("turns").notNull().default(0),
    stepBudget: integer("step_budget").notNull().default(12),
    result: text("result"),
    error: text("error"),
    needsHuman: boolean("needs_human").notNull().default(false),
    humanReason: text("human_reason"),
    jobRunId: text("job_run_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    startedAt: timestamp("started_at"),
    finishedAt: timestamp("finished_at"),
  },
  (t) => [index("agent_tasks_user_idx").on(t.userId), index("agent_tasks_status_idx").on(t.status)]
);

export const agentTaskSteps = pgTable(
  "agent_task_steps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => agentTasks.id, { onDelete: "cascade" }),
    idx: integer("idx").notNull(),
    // thought | tool | observation | result | error | human
    kind: text("kind").notNull(),
    name: text("name"),
    detail: text("detail"),
    data: jsonb("data").$type<unknown>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("agent_task_steps_task_idx").on(t.taskId)]
);

/* ---------- Outreach queue (draft → human approval → send) ---------- */

/**
 * One personalized message waiting for (or past) human approval. Drafts are cheap and tool-only;
 * sending is executed on the user's Cloud Computer one item at a time, only after approval.
 */
export const outreachItems = pgTable(
  "outreach_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
    taskId: uuid("task_id").references(() => agentTasks.id, { onDelete: "set null" }),
    // 'x' today; the column exists so e-mail/LinkedIn drafts can share the queue later.
    channel: text("channel").notNull().default("x"),
    targetHandle: text("target_handle").notNull(),
    targetName: text("target_name"),
    targetUrl: text("target_url").notNull(),
    message: text("message").notNull(),
    // draft | queued | sending | sent | failed | skipped | blocked
    status: text("status").notNull().default("draft"),
    error: text("error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    approvedAt: timestamp("approved_at"),
    sentAt: timestamp("sent_at"),
  },
  (t) => [
    index("outreach_items_user_idx").on(t.userId),
    index("outreach_items_status_idx").on(t.status),
    uniqueIndex("outreach_items_user_target_idx").on(t.userId, t.channel, t.targetHandle),
  ]
);

export type AgentTask = typeof agentTasks.$inferSelect;
export type AgentTaskStep = typeof agentTaskSteps.$inferSelect;
export type OutreachItem = typeof outreachItems.$inferSelect;

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
export type Business = typeof businesses.$inferSelect;
export type NewBusiness = typeof businesses.$inferInsert;
export type BusinessStatus = (typeof businessStatus.enumValues)[number];
export type ProductType = (typeof productType.enumValues)[number];
export type LeadRun = typeof leadRuns.$inferSelect;
export type NewLeadRun = typeof leadRuns.$inferInsert;
export type LeadRunStatus = (typeof leadRunStatus.enumValues)[number];
export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
export type LeadPlatform = (typeof leadPlatform.enumValues)[number];
export type EmailSource = (typeof emailSource.enumValues)[number];
export type LeadRunMode = (typeof leadRunMode.enumValues)[number];
export type HumanAction = (typeof humanAction.enumValues)[number];
export type LeadSource = (typeof leadSource.enumValues)[number];
export type Computer = typeof computers.$inferSelect;
export type SocialPlatform = (typeof socialPlatform.enumValues)[number];
export type SocialStatus = (typeof socialStatus.enumValues)[number];
export type SocialConnection = typeof socialConnections.$inferSelect;

export type LeadSchedule = typeof leadSchedules.$inferSelect;
export type WebhookType = (typeof webhookType.enumValues)[number];
export type LeadAlert = typeof leadAlerts.$inferSelect;
export type NewLeadAlert = typeof leadAlerts.$inferInsert;

export type Integration = typeof integrations.$inferSelect;
export type NewIntegration = typeof integrations.$inferInsert;
export type Pipeline = typeof pipelines.$inferSelect;
export type NewPipeline = typeof pipelines.$inferInsert;
export type OutreachLog = typeof outreachLogs.$inferSelect;
export type NewOutreachLog = typeof outreachLogs.$inferInsert;

export const proRequests = pgTable(
  "pro_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userEmail: text("user_email").notNull(),
    userName: text("user_name"),
    companyName: text("company_name").notNull(),
    companyWebsite: text("company_website"),
    role: text("role").notNull(),
    teamSize: text("team_size").notNull(),
    useCase: text("use_case").notNull(),
    status: text("status").notNull().default("pending"),
    adminNote: text("admin_note"),
    reviewedAt: timestamp("reviewed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("pro_requests_user_idx").on(t.userId),
    index("pro_requests_status_idx").on(t.status),
  ]
);

export type ProRequest = typeof proRequests.$inferSelect;
export type NewProRequest = typeof proRequests.$inferInsert;

export const alertSettings = pgTable(
  "alert_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" })
      .unique(),
    webhookUrl: text("webhook_url"),
    webhookType: text("webhook_type").notNull().default("generic"),
    minScore: integer("min_score").notNull().default(80),
    notifyOnEmailFound: boolean("notify_on_email_found").notNull().default(true),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("alert_settings_user_idx").on(t.userId)]
);

export type AlertSetting = typeof alertSettings.$inferSelect;
export type NewAlertSetting = typeof alertSettings.$inferInsert;
export type NewBusinessMember = typeof businessMembers.$inferInsert;
export type BusinessMemberRole = (typeof businessMemberRole.enumValues)[number];
