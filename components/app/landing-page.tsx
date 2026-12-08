"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Cpu,
  Globe,
  Layers,
  Loader2,
  Lock,
  Mail,
  Monitor,
  MousePointer2,
  Radar,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { SignalHorizon, StageHeading, StageSection } from "@/components/app/stage";
import {
  ResendLogo,
  SendGridLogo,
  SmartleadLogo,
  InstantlyLogo,
  HubSpotLogo,
} from "@/components/app/company-logos";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { askFaqQuestionAction } from "@/app/actions/faq";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*                               DATA & FIXTURES                              */
/* -------------------------------------------------------------------------- */

const HERO_TABS = [
  {
    id: "x",
    label: "X / Twitter",
    badge: "96/100",
    command: "velosig scan --source x --intent '>=80' --deanon",
    leadName: "Marcus Vance",
    leadRole: "CEO & Founder · ApexMedia.agency",
    leadEmail: "marcus@apexmedia.agency",
    signalQuote: "Cold email open rates dropped to 14% across 3 domains. Looking for an intent-based alternative.",
    draftTitle: "90/10 Help-First Draft",
    draftBody:
      "Marcus — saw your note on deliverability dropping across 3 domains. Switching to live social intent triggers raised our reply rate from 1.4% to 18% without increasing send volume.",
    toast: "Slack alert sent · Draft queued for approval",
  },
  {
    id: "companies",
    label: "Companies",
    badge: "94/100",
    command: "velosig scan --target startups,enterprises --hiring 'RevOps'",
    leadName: "FinScale Technologies",
    leadRole: "Series A · 48 employees · B2B SaaS",
    leadEmail: "alex@finscale.io",
    signalQuote: "Hiring Head of RevOps & evaluating outbound intent tooling after migrating off legacy CRM.",
    draftTitle: "Account Brief & Decision Maker",
    draftBody:
      "Matched CTO Alex Mercer via GitHub + /team page. Company raised $12M Series A 60 days ago and posted 2 outbound automation roles.",
    toast: "Company enriched · Decision maker verified",
  },
  {
    id: "reddit",
    label: "Reddit",
    badge: "92/100",
    command: "velosig scan --source reddit --sub r/SaaS --anti-ban",
    leadName: "Alex Mercer",
    leadRole: "CTO · FinScale.io",
    leadEmail: "alex@finscale.io",
    signalQuote: "Need an AI SRE agent to cut on-call alert noise. Happy to pay for something that works out of the box.",
    draftTitle: "Anti-Shadowban Reply (0 links)",
    draftBody:
      "We hit the exact same pager fatigue at 40+ microservices. Deduplicating by deployment SHA before routing cut our false pages by 70%.",
    toast: "r/SaaS rules checked (bansLinks: true) · Safe reply ready",
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    badge: "89/100",
    command: "velosig scan --source linkedin --competitor 'Intercom'",
    leadName: "Sarah Chen",
    leadRole: "VP Growth · CloudScale",
    leadEmail: "sarah@cloudscale.dev",
    signalQuote: "Anyone else migrating off legacy chat widgets? Renewal just jumped 3x with zero new features.",
    draftTitle: "90/10 Help-First Draft",
    draftBody:
      "Sarah — saw your post on renewal spikes. Happy to share the 3-step migration checklist teams use when moving support workflows without downtime.",
    toast: "Synced to HubSpot · Ready for review",
  },
] as const;

const GRID_FEATURES = [
  { icon: Zap, title: "Built for speed", desc: "Stream live buying signals from X, Reddit, LinkedIn & web in seconds." },
  { icon: Building2, title: "Companies & startups", desc: "Target startups, enterprises & teams hiring or switching tools." },
  { icon: Radar, title: "Signal-stacking", desc: "De-anonymize handles into verified decision-makers and domains." },
  { icon: ShieldCheck, title: "Anti-shadowban guard", desc: "Checks subreddit rules and enforces 90/10 value-first replies." },
  { icon: BellDotIcon, title: "Speed-to-lead alerts", desc: "Instant Slack, Discord & Telegram pings when a lead scores 80+." },
  { icon: Layers, title: "1-click CRM sync", desc: "Download CSV/JSON or push straight to Smartlead, Instantly & HubSpot." },
  { icon: Monitor, title: "Cloud Computer", desc: "Isolated Chrome session navigates gated feeds safely in real time." },
  { icon: Lock, title: "Human-in-the-loop", desc: "100% read-only discovery. Nothing posts or sends without approval." },
];

function BellDotIcon(props: { className?: string; strokeWidth?: number }) {
  return <Sparkles {...props} />;
}

const AI_PROMPTS = [
  {
    id: "buyers",
    label: "Find SaaS buyers",
    prompt: "Find founders complaining about cold email deliverability in the last 48h",
    resultTitle: "14 high-intent buyers qualified (avg score 91/100)",
    bullets: [
      "Marcus Vance (CEO @ ApexMedia) · marcus@apexmedia.agency · Score 96",
      "Elena Rostova (Head of Growth @ StackFlow) · elena@stackflow.io · Score 91",
      "Drafted 90/10 help-first replies with zero promotional links",
    ],
  },
  {
    id: "companies",
    label: "Target startups",
    prompt: "Surface Series A startups & enterprises hiring RevOps or switching CRMs",
    resultTitle: "9 target companies + verified decision-makers",
    bullets: [
      "FinScale.io (48 employees, Series A) → CTO Alex Mercer (alex@finscale.io)",
      "CloudScale.dev (120 employees) → VP Growth Sarah Chen (sarah@cloudscale.dev)",
      "Auto-enriched company domains via official /team & /about pages",
    ],
  },
  {
    id: "deanon",
    label: "De-anonymize handle",
    prompt: "Trace u/alex_dev on r/SaaS to a verified B2B company & email",
    resultTitle: "Identity trail resolved in 1.8s",
    bullets: [
      "u/alex_dev → GitHub @alex_mercer → CTO @ FinScale.io",
      "Verified email: alex@finscale.io (matched on finscale.io/team)",
      "Confidence: 98% · Ready for Slack alert & CRM export",
    ],
  },
] as const;

const CAPABILITY_STRIP = [
  { icon: Cpu, title: "Intent qualification", desc: "Scores every post 0–100 on urgency, budget, and ICP fit." },
  { icon: Building2, title: "Account discovery", desc: "Surfaces startups & enterprises showing expansion signals." },
  { icon: Mail, title: "Verified emails", desc: "Extracts real contacts from bios, /team pages & Hunter." },
  { icon: ShieldCheck, title: "Rule-aware drafts", desc: "Respects community link bans and 90/10 help-first framing." },
  { icon: CalendarClock, title: "Scheduled sweeps", desc: "Runs daily or hourly sweeps automatically in the background." },
];

const TESTIMONIALS = [
  {
    quote: "Velosig caught three Series A founders asking for our exact category on X before any competitor saw the threads.",
    author: "Daniel Park",
    handle: "@dpark_gtm · Head of Growth",
  },
  {
    quote: "The anti-shadowban guard and de-anonymization trail turned Reddit from a zero-reply channel into 18% positive replies.",
    author: "Maya Lin",
    handle: "@mayalin · Founder at RelayOps",
  },
  {
    quote: "Having Slack alerts fire the second an 85+ intent lead drops lets our AEs respond in under 4 minutes.",
    author: "Jonas Weber",
    handle: "@jweber · VP Revenue",
  },
];

const DEFAULT_FAQS = [
  {
    q: "Does Velosig auto-post comments or send cold DMs without my permission?",
    a: "Never. Velosig is 100% read-only during discovery. Every reply, email, and X DM is saved as a draft for human review before anything is sent.",
  },
  {
    q: "Can it find target companies and startups, not just individual people?",
    a: "Yes. Velosig scans for both individual buyers and target companies, startups, and enterprises showing hiring, migration, or tool-switching signals.",
  },
  {
    q: "How does de-anonymization find verified business emails?",
    a: "Velosig stacks public bio links, GitHub/LinkedIn handles, and official company /team or /contact pages to resolve usernames to verified decision-makers without guessing addresses.",
  },
  {
    q: "What CRMs and alert channels are supported?",
    a: "Real-time webhooks for Slack, Discord, and Telegram fire on ≥80 intent scores, alongside 1-click export to CSV, JSON, Smartlead, Instantly, and HubSpot.",
  },
];

/* -------------------------------------------------------------------------- */
/*                                 COMPONENT                                  */
/* -------------------------------------------------------------------------- */

export function LandingPage({ signedIn = false }: { signedIn?: boolean }) {
  const [activeTab, setActiveTab] = useState<string>("x");
  const [cursorStep, setCursorStep] = useState(0);
  const [aiPromptId, setAiPromptId] = useState<string>("buyers");
  const [billingPeriod, setBillingPeriod] = useState<string>("monthly");
  const [faqQuery, setFaqQuery] = useState("");
  const [faqAnswer, setFaqAnswer] = useState<{ answer: string; topic?: string } | null>(null);
  const [faqError, setFaqError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Gentle Stageshow cursor choreography in hero
  useEffect(() => {
    const id = window.setInterval(() => {
      setCursorStep((prev) => (prev + 1) % 3);
    }, 2800);
    return () => window.clearInterval(id);
  }, []);

  const currentHero = HERO_TABS.find((t) => t.id === activeTab) ?? HERO_TABS[0];
  const currentAi = AI_PROMPTS.find((p) => p.id === aiPromptId) ?? AI_PROMPTS[0];

  const handleFaqSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqQuery.trim()) return;
    setFaqError(null);
    startTransition(async () => {
      const res = await askFaqQuestionAction(faqQuery);
      if (res.error) {
        setFaqError(res.error);
      } else if (res.answer) {
        setFaqAnswer({ answer: res.answer, topic: res.topic });
      }
    });
  };

  return (
    <div className="marketing-scroll min-h-dvh text-foreground">
      <SaasNavbar signedIn={signedIn} />

      <main>
        {/* ------------------------------------------------------------------ */}
        {/* BEAT 1: HERO + RISING EMERALD HORIZON + STAGESHOW WORKSPACE        */}
        {/* ------------------------------------------------------------------ */}
        <section id="simulation" className="hero-stage">
          <SignalHorizon />

          <div className="stage-container">
            <div className="hero-copy">
              <div className="mb-6 flex justify-center">
                <span className="reflect-pill">
                  <span className="size-1.5 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]" />
                  <span>New: Company &amp; Startup Intent Radar</span>
                </span>
              </div>

              <h1 className="text-foreground">
                Find buyers <span className="text-gradient">before they search</span>
              </h1>

              <p className="stage-description mt-5 max-w-2xl text-base sm:text-lg">
                Velosig scans X, Reddit, LinkedIn &amp; the web for high-intent people, startups, and
                enterprises — verified and ready for 90/10 outreach.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link href={signedIn ? "/dashboard" : "/sign-up"}>
                  <Button size="lg" className="h-11 rounded-full px-6 text-sm font-semibold glow-primary">
                    {signedIn ? "Open Dashboard" : "Start free trial"}
                    <ArrowUpRight className="ml-1.5 size-4" />
                  </Button>
                </Link>
                <Link href="#ai-agent">
                  <Button variant="outline" size="lg" className="h-11 rounded-full border-border/80 bg-card/60 px-6 text-sm backdrop-blur-md">
                    Watch live stageshow
                  </Button>
                </Link>
              </div>
            </div>

            {/* Stageshow Product Window */}
            <div className="hero-preview mt-14 sm:mt-16">
              <div className="product-frame mx-auto max-w-5xl">
                <div className="relative overflow-hidden rounded-[1.15rem] border border-border/80 bg-card/95 backdrop-blur-xl">
                  {/* Window Chrome */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-background/60 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full bg-muted-foreground/30" />
                      <span className="size-2.5 rounded-full bg-muted-foreground/30" />
                      <span className="size-2.5 rounded-full bg-primary/80" />
                      <span className="ml-3 hidden font-mono text-[11px] text-muted-foreground sm:inline">
                        {currentHero.command}
                      </span>
                    </div>

                    <Tabs value={activeTab} onValueChange={setActiveTab}>
                      <TabsList className="h-8 bg-secondary/70 p-0.5">
                        {HERO_TABS.map((tab) => (
                          <TabsTrigger key={tab.id} value={tab.id} className="h-7 px-3 text-xs">
                            {tab.label}
                          </TabsTrigger>
                        ))}
                      </TabsList>
                    </Tabs>
                  </div>

                  {/* Stageshow Body */}
                  <div className="relative grid md:grid-cols-[220px_1fr]">
                    {/* Animated Stageshow Cursor */}
                    <div
                      aria-hidden
                      className="stageshow-cursor hidden md:block"
                      style={{
                        transform:
                          cursorStep === 0
                            ? "translate(280px, 52px)"
                            : cursorStep === 1
                              ? "translate(520px, 148px)"
                              : "translate(680px, 248px)",
                      }}
                    >
                      <MousePointer2 className="size-5 fill-primary text-primary-foreground drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]" />
                    </div>

                    {/* Quiet Sidebar */}
                    <aside className="hidden border-r border-border/60 bg-background/40 p-4 md:block">
                      <div className="space-y-1.5">
                        {[
                          { icon: Radar, label: "Intent Radar", active: true },
                          { icon: Building2, label: "Companies", active: activeTab === "companies" },
                          { icon: Users, label: "People", active: activeTab !== "companies" },
                          { icon: Mail, label: "Outreach", active: false },
                          { icon: CalendarClock, label: "Schedules", active: false },
                        ].map((item) => {
                          const Icon = item.icon;
                          return (
                            <div
                              key={item.label}
                              className={cn(
                                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs",
                                item.active
                                  ? "bg-primary/12 font-medium text-primary"
                                  : "text-muted-foreground"
                              )}
                            >
                              <Icon className="size-3.5" />
                              <span>{item.label}</span>
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-6 space-y-2 border-t border-border/50 pt-4">
                        <div className="h-2 w-24 rounded-full bg-muted/80" />
                        <div className="h-2 w-16 rounded-full bg-muted/60" />
                        <div className="h-2 w-20 rounded-full bg-muted/50" />
                      </div>
                    </aside>

                    {/* Focal Stage Area */}
                    <div className="p-5 sm:p-7">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <span className="text-base font-semibold tracking-tight text-foreground">
                              {currentHero.leadName}
                            </span>
                            <Badge variant="secondary" className="border border-primary/30 bg-primary/12 font-mono text-[11px] text-primary">
                              {currentHero.badge}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">{currentHero.leadRole}</p>
                        </div>

                        <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background/70 px-3 py-1 text-xs">
                          <Mail className="size-3.5 text-primary" />
                          <span className="font-mono text-[11px] text-foreground">{currentHero.leadEmail}</span>
                        </div>
                      </div>

                      <div className="mt-5 rounded-xl border border-border/70 bg-background/60 p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                          Live Intent Signal
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">
                          &ldquo;{currentHero.signalQuote}&rdquo;
                        </p>
                      </div>

                      <div className="mt-4 rounded-xl border border-primary/25 bg-primary/[0.04] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-primary">{currentHero.draftTitle}</span>
                          <span className="text-[11px] text-muted-foreground">Human review required</span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                          {currentHero.draftBody}
                        </p>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-4">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <CheckCircle2 className="size-3.5 text-primary" />
                          <span>{currentHero.toast}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button variant="outline" size="sm" className="h-8 rounded-full text-xs">
                            Export CRM
                          </Button>
                          <Button size="sm" className="h-8 rounded-full text-xs">
                            Approve Draft
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------------ */}
        {/* BEAT 2: 8-ITEM HAIRLINE GRID (REFLECT 00:03-00:05)                 */}
        {/* ------------------------------------------------------------------ */}
        <StageSection id="how">
          <div className="reflect-hairline-grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {GRID_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="reflect-hairline-cell p-6 sm:p-7">
                  <div className="mb-4 grid size-9 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
                    <Icon className="size-4" strokeWidth={1.7} />
                  </div>
                  <h3 className="text-sm font-semibold tracking-tight text-foreground">{feat.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </StageSection>

        {/* ------------------------------------------------------------------ */}
        {/* BEAT 3: AI AGENT + VERTICAL BEAM (REFLECT 00:06-00:19)             */}
        {/* ------------------------------------------------------------------ */}
        <StageSection id="ai-agent" className="reflect-beam">
          <StageHeading
            eyebrow="Velosig AI"
            title="Prospect with an AI agent"
            description="Ask Velosig to surface high-intent buyers, startups, or enterprises — then qualify, de-anonymize, and draft value-first replies."
          />

          <div className="mx-auto mt-12 max-w-3xl">
            <div className="mb-4 flex flex-wrap justify-center gap-2">
              {AI_PROMPTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAiPromptId(item.id)}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all",
                    aiPromptId === item.id
                      ? "border-primary/50 bg-primary/15 text-primary"
                      : "border-border/70 bg-card/60 text-muted-foreground hover:text-foreground"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <Card className="overflow-hidden border-border/80 bg-card/90 p-5 backdrop-blur-xl sm:p-6 glow-primary">
              <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/70 px-4 py-3">
                <Bot className="size-4 shrink-0 text-primary" />
                <span className="text-xs text-foreground sm:text-sm">{currentAi.prompt}</span>
              </div>

              <div className="mt-4 rounded-xl border border-primary/25 bg-primary/[0.04] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <Sparkles className="size-3.5" />
                  <span>{currentAi.resultTitle}</span>
                </div>
                <ul className="mt-3 space-y-2">
                  {currentAi.bullets.map((line) => (
                    <li key={line} className="flex items-start gap-2 text-xs text-muted-foreground sm:text-sm">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          </div>

          <div className="mx-auto mt-14 grid max-w-4xl grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITY_STRIP.map((cap) => {
              const Icon = cap.icon;
              return (
                <div key={cap.title} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-border/70 bg-card text-primary">
                    <Icon className="size-4" />
                  </span>
                  <div>
                    <h3 className="text-xs font-semibold text-foreground">{cap.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{cap.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </StageSection>

        {/* ------------------------------------------------------------------ */}
        {/* BEAT 4: SIGNAL-STACKING & COMPANY GRAPH (REFLECT 00:20-00:24)      */}
        {/* ------------------------------------------------------------------ */}
        <StageSection id="signal-stacking" horizon>
          <StageHeading
            eyebrow="Signal-stacking"
            title="Every buyer signal, connected"
            description="Reverse-engineer anonymous social handles into verified company decision-makers, domains, and account context."
          />

          <div className="mt-12 grid gap-6 lg:grid-cols-2">
            <Card className="border-border/70 bg-card/75 p-6 backdrop-blur-md">
              <div className="text-xs font-medium text-primary">Identity Resolution Graph</div>
              <div className="mt-5 space-y-3">
                {[
                  { node: "u/alex_dev", meta: "Reddit r/SaaS thread", status: "Signal" },
                  { node: "github.com/alex_mercer", meta: "Bio & commit domain match", status: "Linked" },
                  { node: "Alex Mercer · CTO @ FinScale.io", meta: "alex@finscale.io (98% verified)", status: "Qualified" },
                ].map((step, i) => (
                  <div key={step.node} className="flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-4 py-3">
                    <div>
                      <div className="font-mono text-xs font-medium text-foreground">{step.node}</div>
                      <div className="text-[11px] text-muted-foreground">{step.meta}</div>
                    </div>
                    <Badge variant="outline" className="border-primary/30 text-[10px] text-primary">
                      {i + 1}. {step.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="border-border/70 bg-card/75 p-6 backdrop-blur-md">
              <div className="text-xs font-medium text-primary">Company &amp; Startup Targeting</div>
              <div className="mt-5 space-y-3">
                {[
                  { co: "FinScale Technologies", tag: "Series A · 48 staff", signal: "Hiring Head of RevOps" },
                  { co: "CloudScale Dev", tag: "Growth · 120 staff", signal: "Evaluating CRM migration" },
                  { co: "ApexMedia Agency", tag: "B2B Agency · 22 staff", signal: "Outbound deliverability pain" },
                ].map((item) => (
                  <div key={item.co} className="flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-4 py-3">
                    <div>
                      <div className="text-xs font-semibold text-foreground">{item.co}</div>
                      <div className="text-[11px] text-muted-foreground">{item.signal}</div>
                    </div>
                    <span className="font-mono text-[11px] text-primary">{item.tag}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </StageSection>

        {/* ------------------------------------------------------------------ */}
        {/* BEAT 5: CONCENTRIC RADAR & CLOUD COMPUTER (REFLECT 00:25-00:27)    */}
        {/* ------------------------------------------------------------------ */}
        <StageSection id="copilot">
          <div className="relative mx-auto flex max-w-2xl flex-col items-center text-center">
            <div className="relative mb-6 grid size-28 place-items-center">
              <span className="absolute inset-0 rounded-full border border-primary/25 animate-ping-slow" />
              <span className="absolute inset-3 rounded-full border border-primary/35" />
              <span className="grid size-14 place-items-center rounded-2xl border border-primary/40 bg-primary/15 text-primary glow-primary">
                <Radar className="size-7 animate-radar" />
              </span>
            </div>

            <StageHeading
              eyebrow="Cloud Computer"
              title="Never miss a live buyer"
              description="An isolated Cloud Computer Chrome session navigates gated feeds safely, pauses for human takeover on 2FA, and stops the moment your lead cap is met."
            />
          </div>
        </StageSection>

        {/* ------------------------------------------------------------------ */}
        {/* BEAT 6: HARDENED SAFETY (REFLECT 00:28-00:30)                      */}
        {/* ------------------------------------------------------------------ */}
        <StageSection id="security">
          <div className="mx-auto max-w-2xl text-center">
            <div className="mx-auto mb-5 grid size-12 place-items-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
              <Lock className="size-5" />
            </div>
            <StageHeading
              eyebrow="Safety"
              title="Read-only by design"
              description="Zero auto-posting, zero auto-DMs, and zero guessed email addresses. Every outreach draft waits for your explicit approval."
            />
          </div>
        </StageSection>

        {/* ------------------------------------------------------------------ */}
        {/* BEAT 7: INTEGRATIONS ORBIT (REFLECT 00:34-00:35)                   */}
        {/* ------------------------------------------------------------------ */}
        <StageSection id="channels">
          <StageHeading
            eyebrow="Integrations"
            title="Use Velosig with your stack"
            description="Push qualified leads straight to Slack, Discord, Telegram, Resend, SendGrid, Smartlead, Instantly, or HubSpot."
          />

          <div className="mx-auto mt-12 grid max-w-4xl gap-4 sm:grid-cols-2">
            {[
              { name: "Resend & SendGrid", desc: "Send 1-click outreach emails with verified sender domains.", logo: <ResendLogo className="size-6" /> },
              { name: "Smartlead & Instantly", desc: "Push enriched leads straight into active outbound campaigns.", logo: <SmartleadLogo className="size-6" /> },
              { name: "HubSpot CRM", desc: "Sync contacts, intent scores, and source threads in 1 click.", logo: <HubSpotLogo className="size-6" /> },
              { name: "SendGrid & Instantly", desc: "Real-time webhook triggers for ≥80 speed-to-lead alerts.", logo: <InstantlyLogo className="size-6" /> },
            ].map((item, idx) => (
              <Card key={item.name + idx} className="flex items-start gap-4 border-border/70 bg-card/75 p-5">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-border/70 bg-background/80">
                  {item.logo}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">{item.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.desc}</p>
                </div>
              </Card>
            ))}
          </div>
          <div className="mt-6 flex items-center justify-center gap-6 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><SendGridLogo className="size-4" /> SendGrid</span>
            <span className="inline-flex items-center gap-1.5"><Globe className="size-4 text-primary" /> CSV &amp; JSON Export</span>
          </div>
        </StageSection>

        {/* ------------------------------------------------------------------ */}
        {/* BEAT 8: LUMINOUS EMERALD ORB PRICING (REFLECT 00:36-00:40)         */}
        {/* ------------------------------------------------------------------ */}
        <StageSection id="pricing" className="reflect-orb">
          <StageHeading
            eyebrow="Get access"
            title="Simple, transparent pricing"
            description="Start free with 2 daily intent sweeps, or upgrade to Pro for scheduled automation and unlimited leads."
          />

          <div className="mt-8 flex justify-center">
            <Tabs value={billingPeriod} onValueChange={setBillingPeriod}>
              <TabsList className="bg-card/80 border border-border/70">
                <TabsTrigger value="monthly">Monthly</TabsTrigger>
                <TabsTrigger value="annual">Annual (Save 20%)</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="mx-auto mt-10 grid max-w-3xl gap-6 md:grid-cols-2">
            <Card className="border-border/70 bg-card/80 p-6 backdrop-blur-xl">
              <div className="text-sm font-semibold text-foreground">Free</div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-4xl font-semibold tracking-tight">$0</span>
                <span className="text-xs text-muted-foreground">/month</span>
              </div>
              <ul className="mt-6 space-y-2.5 text-xs text-muted-foreground">
                {["2 intent sweeps per day", "5 qualified leads per run", "People & company discovery", "CSV / JSON export"].map((f) => (
                  <li key={f} className="flex items-center gap-2"><Check className="size-3.5 text-primary" />{f}</li>
                ))}
              </ul>
              <Link href={signedIn ? "/dashboard" : "/sign-up"} className="mt-6 block">
                <Button variant="outline" className="w-full rounded-full">Start free</Button>
              </Link>
            </Card>

            <Card className="border-primary/40 bg-card/90 p-6 backdrop-blur-xl glow-primary">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-foreground">Pro</span>
                <Badge className="bg-primary text-primary-foreground text-[10px]">Popular</Badge>
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-4xl font-semibold tracking-tight">
                  {billingPeriod === "annual" ? "$39" : "$49"}
                </span>
                <span className="text-xs text-muted-foreground">/month</span>
              </div>
              <ul className="mt-6 space-y-2.5 text-xs text-muted-foreground">
                {["10 intent sweeps per day", "Up to 100 leads per run", "Slack, Discord & Telegram alerts", "1-click HubSpot, Smartlead & Instantly"].map((f) => (
                  <li key={f} className="flex items-center gap-2"><Check className="size-3.5 text-primary" />{f}</li>
                ))}
              </ul>
              <Link href={signedIn ? "/billing" : "/sign-up"} className="mt-6 block">
                <Button className="w-full rounded-full">Start 14-day trial</Button>
              </Link>
            </Card>
          </div>
        </StageSection>

        {/* ------------------------------------------------------------------ */}
        {/* BEAT 9: TESTIMONIALS + INTERACTIVE FAQ + FINAL CTA                 */}
        {/* ------------------------------------------------------------------ */}
        <StageSection id="faq">
          <StageHeading
            eyebrow="Wall of love"
            title="Loved by growth teams"
          />

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <Card key={t.author} className="border-border/70 bg-card/70 p-5">
                <p className="text-xs leading-relaxed text-foreground/90">&ldquo;{t.quote}&rdquo;</p>
                <div className="mt-4 text-xs font-semibold text-foreground">{t.author}</div>
                <div className="text-[11px] text-muted-foreground">{t.handle}</div>
              </Card>
            ))}
          </div>

          <div className="mx-auto mt-16 max-w-3xl">
            <h3 className="text-center text-lg font-semibold tracking-tight">Ask anything about Velosig</h3>
            <form onSubmit={handleFaqSubmit} className="mt-4 flex gap-2">
              <Input
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                placeholder="Ask about company targeting, safety, or CRM integrations..."
                className="h-10 rounded-full bg-card/80 px-4 text-sm"
              />
              <Button type="submit" disabled={isPending} className="h-10 rounded-full px-5">
                {isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </Button>
            </form>

            {faqError && <p className="mt-2 text-xs text-destructive">{faqError}</p>}
            {faqAnswer && (
              <Card className="mt-4 border-primary/30 bg-primary/[0.04] p-4 text-sm text-foreground">
                {faqAnswer.topic && <Badge variant="outline" className="mb-2 text-[10px]">{faqAnswer.topic}</Badge>}
                <p className="leading-relaxed">{faqAnswer.answer}</p>
              </Card>
            )}

            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {DEFAULT_FAQS.map((item) => (
                <Card key={item.q} className="border-border/60 bg-card/60 p-4">
                  <div className="text-xs font-semibold text-foreground">{item.q}</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{item.a}</p>
                </Card>
              ))}
            </div>
          </div>
        </StageSection>

        <StageSection horizon className="border-b-0">
          <div className="mx-auto max-w-2xl text-center">
            <span className="reflect-pill mb-5">Get started</span>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">
              Find your next buyers today
            </h2>
            <p className="mt-4 text-sm text-muted-foreground sm:text-base">
              Never miss a high-intent buyer, startup, or enterprise signal again.
            </p>
            <div className="mt-8 flex justify-center">
              <Link href={signedIn ? "/dashboard" : "/sign-up"}>
                <Button size="lg" className="h-11 rounded-full px-7 text-sm font-semibold glow-primary">
                  {signedIn ? "Open Dashboard" : "Start free trial"}
                  <ArrowRight className="ml-1.5 size-4" />
                </Button>
              </Link>
            </div>
          </div>
        </StageSection>
      </main>

      <SaasFooter />
    </div>
  );
}
