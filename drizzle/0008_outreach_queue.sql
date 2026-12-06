CREATE TYPE "public"."agent_task_status" AS ENUM('queued', 'running', 'waiting_human', 'succeeded', 'failed', 'cancelled');--> statement-breakpoint
CREATE TABLE "agent_task_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"idx" integer NOT NULL,
	"kind" text NOT NULL,
	"name" text,
	"detail" text,
	"data" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" integer NOT NULL,
	"business_id" uuid,
	"title" text NOT NULL,
	"instruction" text NOT NULL,
	"status" "agent_task_status" DEFAULT 'queued' NOT NULL,
	"mode" text DEFAULT 'autopilot' NOT NULL,
	"progress" integer DEFAULT 0 NOT NULL,
	"turns" integer DEFAULT 0 NOT NULL,
	"step_budget" integer DEFAULT 12 NOT NULL,
	"result" text,
	"error" text,
	"needs_human" boolean DEFAULT false NOT NULL,
	"human_reason" text,
	"job_run_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"started_at" timestamp,
	"finished_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "outreach_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" integer NOT NULL,
	"lead_id" uuid,
	"task_id" uuid,
	"channel" text DEFAULT 'x' NOT NULL,
	"target_handle" text NOT NULL,
	"target_name" text,
	"target_url" text NOT NULL,
	"message" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"approved_at" timestamp,
	"sent_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "agent_task_steps" ADD CONSTRAINT "agent_task_steps_task_id_agent_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."agent_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_tasks" ADD CONSTRAINT "agent_tasks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_tasks" ADD CONSTRAINT "agent_tasks_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_items" ADD CONSTRAINT "outreach_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_items" ADD CONSTRAINT "outreach_items_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_items" ADD CONSTRAINT "outreach_items_task_id_agent_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."agent_tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_task_steps_task_idx" ON "agent_task_steps" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "agent_tasks_user_idx" ON "agent_tasks" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "agent_tasks_status_idx" ON "agent_tasks" USING btree ("status");--> statement-breakpoint
CREATE INDEX "outreach_items_user_idx" ON "outreach_items" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "outreach_items_status_idx" ON "outreach_items" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "outreach_items_user_target_idx" ON "outreach_items" USING btree ("user_id","channel","target_handle");