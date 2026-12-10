import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Code2,
  Cpu,
  Database,
  Globe,
  KeyRound,
  Mail,
  MessageSquare,
  Radar,
  Send,
  Terminal,
  Webhook,
} from "lucide-react";
import AnimatedContent from "@/components/AnimatedContent";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { MarketingHero } from "@/components/app/marketing-hero";
import { VelosigLogoStrip, VelosigSpotlightCard } from "@/components/app/velosig-bits";
import { Button } from "@/components/ui/button";
import {
  HubSpotLogo,
  InstantlyLogo,
  ResendLogo,
  SendGridLogo,
  SmartleadLogo,
} from "@/components/app/company-logos";
import { getCurrentUser } from "@/lib/auth";

const GROUPS = [
  {
    category: "Signal Sources",
    desc: "Discover live buying intent and competitor post engagers across public communities and the web.",
    items: [
      { icon: Radar, name: "X / Twitter", detail: "Deep Search & X DM approval queue" },
      { icon: MessageSquare, name: "Reddit", detail: "Public JSON + subreddit rule guard" },
      { icon: Terminal, name: "Hacker News", detail: "Algolia intent & Ask HN threads" },
      { icon: Code2, name: "GitHub", detail: "Issues, discussions & bio enrichment" },
      { icon: Globe, name: "Bluesky & Web", detail: "XRPC feeds & public /team pages" },
    ],
  },
  {
    category: "Real-Time Alerts",
    desc: "Receive instant speed-to-lead notifications the moment a lead qualifies at ≥ 80 intent score.",
    items: [
      { icon: Bell, name: "Slack", detail: "Channel webhook alerts & reply pings" },
      { icon: Send, name: "Telegram", detail: "Bot notifications & urgent lead alerts" },
      { icon: Webhook, name: "Discord", detail: "Server webhook embeds for teams" },
    ],
  },
  {
    category: "Email & CRM Sync",
    desc: "Dispatch 90/10 outreach, run Step 2 drips, or sync MX-verified leads into your existing stack.",
    items: [
      { logo: ResendLogo, name: "Resend", detail: "Verified email & inbound reply webhooks" },
      { logo: SendGridLogo, name: "SendGrid", detail: "Email dispatch & Inbound Parse tracking" },
      { logo: SmartleadLogo, name: "Smartlead", detail: "1-click campaign lead push" },
      { logo: InstantlyLogo, name: "Instantly", detail: "1-click sequence enrollment" },
      { logo: HubSpotLogo, name: "HubSpot", detail: "Direct CRM contact sync" },
      { icon: Database, name: "CSV / JSON", detail: "Clean export from Leads or Assistant" },
    ],
  },
  {
    category: "BYOK AI Models",
    desc: "Connect your own encrypted API key in Marketplace with automatic platform fallback.",
    items: [
      { icon: Cpu, name: "OpenAI", detail: "GPT models with tool-calling check" },
      { icon: Cpu, name: "Google Gemini", detail: "Gemini Flash & Pro models" },
      { icon: KeyRound, name: "Cerebras & Groq", detail: "Ultra-fast inference via BYOK" },
      { icon: Mail, name: "OpenRouter", detail: "Access Claude & multi-provider models" },
    ],
  },
];

export const metadata: Metadata = {
  title: "Integrations",
  description:
    "Connect Reddit, X, Hacker News, GitHub, Bluesky, Slack, Discord, Telegram, Resend, SendGrid, Smartlead, Instantly, HubSpot, and BYOK AI models.",
  alternates: { canonical: "/integrations" },
};

export default async function IntegrationsPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground">
      <SaasNavbar signedIn={Boolean(user)} />

      <main className="mx-auto max-w-[1160px] px-4 py-16 sm:px-6 sm:py-24">
        <MarketingHero
          eyebrow="Integrations"
          title="Connected to your entire GTM stack."
          description="From social signal sources to instant Slack alerts, Smartlead sequences, HubSpot CRM, and BYOK AI models."
        />

        <div className="mt-10">
          <VelosigLogoStrip />
        </div>

        <div className="mt-14 space-y-12">
          {GROUPS.map((group) => (
            <section key={group.category} className="space-y-5">
              <div>
                <h2 className="text-2xl font-medium tracking-[-0.03em]">{group.category}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{group.desc}</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((item, idx) => {
                  const Icon = "icon" in item ? item.icon : undefined;
                  const Logo = "logo" in item ? item.logo : undefined;
                  return (
                    <AnimatedContent key={item.name} distance={16} duration={0.45} delay={idx * 0.04}>
                      <VelosigSpotlightCard className="flex h-full items-start gap-3.5 p-5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-border/70 bg-background/70">
                          {Logo ? (
                            <Logo className="size-4" />
                          ) : Icon ? (
                            <Icon className="size-4 text-primary" />
                          ) : null}
                        </span>
                        <div>
                          <div className="text-sm font-medium text-foreground">{item.name}</div>
                          <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
                        </div>
                      </VelosigSpotlightCard>
                    </AnimatedContent>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-16 text-center">
          <Link href={user ? "/marketplace" : "/sign-up"}>
            <Button size="lg" className="h-11 rounded-full px-7 text-sm font-semibold">
              {user ? "Open Marketplace" : "Connect your stack free"}
              <ArrowRight className="ml-1.5 size-4" />
            </Button>
          </Link>
        </div>
      </main>

      <SaasFooter />
    </div>
  );
}
