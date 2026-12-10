import type { Metadata } from "next";
import AnimatedContent from "@/components/AnimatedContent";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { MarketingHero } from "@/components/app/marketing-hero";
import { VelosigSpotlightCard } from "@/components/app/velosig-bits";
import { getCurrentUser } from "@/lib/auth";

const RELEASES = [
  {
    version: "v2.3",
    date: "December 2026",
    title: "Competitor Engager Monitoring, BYOK AI Models, Target Modes & Assistant Custom Email",
    tag: "Latest",
    items: [
      "Added business-scoped Competitor Post Engager Monitoring to capture warm buyers engaging on competitor threads.",
      "Added AI Models (BYOK) in Marketplace for OpenAI, Google Gemini, Cerebras, Groq, and OpenRouter with AES-256-GCM encryption.",
      "Added Target Focus Modes (Individuals, Startups/Companies, Enterprise) and date-based lead filtering.",
      "Added custom email summary dispatch via Resend/SendGrid in the Velosig Assistant with human confirmation.",
      "Added Pro Access Request workflow with Admin Console review, user/business oversight, and live operations.",
    ],
  },
  {
    version: "v2.2",
    date: "December 2026",
    title: "Outreach Audit Trail, Funnel Analytics, Step 2 Drip & Cloud Co-Pilot",
    tag: "Automation",
    items: [
      "Added chronological Outreach Audit Trail & Activity Log inside every Lead Detail modal.",
      "Added Pipeline Funnel Analytics (Total Outreached, Inbound Replies, Average Response Rate %).",
      "Launched Step 2 Automated Drip Follow-Ups with strict anti-spam reply cancellation.",
      "Added 1-Click 'Open in Cloud Computer' Social Reply Co-Pilot for Reddit, X, LinkedIn, Bluesky & GitHub.",
    ],
  },
  {
    version: "v2.1",
    date: "November 2026",
    title: "Gemini 3.8 Flash Upgrade, Live Interactive AI FAQ & 3-Mode Theme Switcher",
    tag: "AI Engine",
    items: [
      "Upgraded all qualification, enrichment, and drafting agents to Gemini 3.8 Flash.",
      "Added Live Gemini AI Question Asker directly in the FAQ section.",
      "Added Light, Dark, and System theme switcher synchronized across landing and app.",
    ],
  },
  {
    version: "v2.0",
    date: "November 2026",
    title: "Automated Pipelines, Integration Marketplace & Inbound Reply Tracking",
    tag: "Major",
    items: [
      "Launched Integration Marketplace with Telegram, Slack, Discord, Resend, SendGrid, Smartlead, Instantly & HubSpot.",
      "Added custom cold email template editor with dynamic variables ({{first_name}}, {{company}}, {{reason}}).",
      "Added /api/webhooks/outreach/reply for real-time inbound reply detection and instant Slack/Telegram alerts.",
    ],
  },
];

export const metadata: Metadata = {
  title: "Changelog",
  description:
    "Product releases, Competitor Engager Monitoring, BYOK AI Models, Target Modes, and automation updates shipped to Velosig.",
  alternates: { canonical: "/changelog" },
};

export default async function ChangelogPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SaasNavbar signedIn={Boolean(user)} />

      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
        <MarketingHero
          align="left"
          eyebrow="Changelog"
          title="What's new in Velosig"
          description="New capabilities, AI engine upgrades, and pipeline automations shipped to Velosig."
        />

        <div className="mt-14 space-y-8 border-l border-border pl-6">
          {RELEASES.map((rel, idx) => (
            <AnimatedContent key={rel.version} distance={18} duration={0.5} delay={idx * 0.06}>
              <article className="relative">
                <span className="absolute -left-[29px] top-6 size-2.5 rounded-full bg-primary ring-4 ring-background" />
                <VelosigSpotlightCard className="space-y-3 p-6">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded bg-primary/15 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                      {rel.version}
                    </span>
                    <span className="rounded border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {rel.tag}
                    </span>
                    <span className="text-xs text-muted-foreground">{rel.date}</span>
                  </div>
                  <h2 className="text-xl font-medium tracking-[-0.02em] text-foreground">{rel.title}</h2>
                  <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                    {rel.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </VelosigSpotlightCard>
              </article>
            </AnimatedContent>
          ))}
        </div>
      </main>

      <SaasFooter />
    </div>
  );
}
