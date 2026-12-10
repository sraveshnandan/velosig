import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Eye,
  GitBranch,
  KeyRound,
  Monitor,
  ShieldCheck,
  Webhook,
  Zap,
} from "lucide-react";
import AnimatedContent from "@/components/AnimatedContent";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { MarketingHero } from "@/components/app/marketing-hero";
import { VelosigSpotlightCard } from "@/components/app/velosig-bits";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "Velosig platform documentation: Quickstart, Quick vs. Deep Search, Competitor Engagers, 90/10 Anti-Shadowban formula, Pipelines, BYOK AI, and Webhooks.",
  alternates: { canonical: "/docs" },
};

export default async function DocsPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SaasNavbar signedIn={Boolean(user)} />

      <main className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 sm:py-20">
        <div className="grid gap-12 lg:grid-cols-[240px_1fr]">
          {/* Docs Sidebar */}
          <aside className="space-y-2 lg:sticky lg:top-24 lg:self-start">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-primary">
              Documentation
            </p>
            <nav className="space-y-1 text-xs">
              <a href="#quickstart" className="block rounded-md bg-secondary/70 px-3 py-2 font-medium text-foreground">
                Quickstart Guide
              </a>
              <a href="#modes" className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary/40 hover:text-foreground">
                Quick vs Deep Search
              </a>
              <a href="#competitors" className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary/40 hover:text-foreground">
                Competitor Engagers
              </a>
              <a href="#90-10" className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary/40 hover:text-foreground">
                90/10 Anti-Shadowban Formula
              </a>
              <a href="#pipelines" className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary/40 hover:text-foreground">
                Pipelines &amp; Step 2 Drip
              </a>
              <a href="#byok" className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary/40 hover:text-foreground">
                BYOK AI &amp; Email Verification
              </a>
              <a href="#webhooks" className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary/40 hover:text-foreground">
                Inbound Reply Webhooks
              </a>
            </nav>
          </aside>

          {/* Docs Content */}
          <div className="max-w-3xl space-y-14">
            <div className="border-b border-border pb-8">
              <MarketingHero
                align="left"
                eyebrow="Velosig Platform Docs"
                icon={<BookOpen className="size-3.5" />}
                title="Velosig Platform Documentation"
                description="Learn how to configure your Ideal Customer Profile (ICP), launch Quick or Cloud Computer Deep Searches, monitor competitor post engagers, connect BYOK AI models, and automate 90/10 outreach pipelines."
              />
            </div>

            <AnimatedContent distance={18} duration={0.5}>
              <section id="quickstart" className="space-y-4">
                <h2 className="flex items-center gap-2 text-2xl font-medium tracking-[-0.03em]">
                  <Zap className="size-5 text-primary" /> 1. Quickstart
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Sign up and enter your product&apos;s website URL. Velosig&apos;s Business Profiler crawls up to 6 pages (home, pricing, features, about, blog) to extract your target buyer roles, pain points, conversational keywords, and competitors.
                </p>
                <VelosigSpotlightCard className="space-y-1.5 p-5 font-mono text-xs">
                  <p className="text-primary">1. Add Business URL → xecurecode.in</p>
                  <p className="text-muted-foreground">2. Choose Target Mode → Individuals, Startups, or Enterprise</p>
                  <p className="text-muted-foreground">3. Click &quot;Generate leads&quot; → Quick Search (public web) or Deep Search (Cloud Computer)</p>
                  <p className="text-muted-foreground">4. Review qualified leads (Score ≥ 80) with De-anonymization trails &amp; 90/10 drafts</p>
                </VelosigSpotlightCard>
              </section>
            </AnimatedContent>

            <AnimatedContent distance={18} duration={0.5}>
              <section id="modes" className="space-y-4">
                <h2 className="flex items-center gap-2 text-2xl font-medium tracking-[-0.03em]">
                  <Monitor className="size-5 text-primary" /> 2. Quick Search vs. Cloud Computer Deep Search
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <VelosigSpotlightCard className="space-y-2 p-5">
                    <h3 className="text-sm font-semibold">Quick Search</h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Queries public Reddit JSON, Hacker News Algolia API, Bluesky XRPC, GitHub issues, and web search. Zero login required.
                    </p>
                  </VelosigSpotlightCard>
                  <VelosigSpotlightCard className="space-y-2 p-5">
                    <h3 className="text-sm font-semibold">Deep Search (Cloud Computer)</h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Launches an isolated Linux + Chrome desktop to explore logged-in X, LinkedIn, and Instagram threads under a strict read-only click allowlist, with Human-in-the-Loop CAPTCHA pause.
                    </p>
                  </VelosigSpotlightCard>
                </div>
              </section>
            </AnimatedContent>

            <AnimatedContent distance={18} duration={0.5}>
              <section id="competitors" className="space-y-4">
                <h2 className="flex items-center gap-2 text-2xl font-medium tracking-[-0.03em]">
                  <Eye className="size-5 text-primary" /> 3. Competitor Post Engager Monitoring
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Track competitor posts scoped per active business workspace. Whenever you switch businesses, your competitor engager feed updates automatically to show only warm engagers relevant to that business.
                </p>
              </section>
            </AnimatedContent>

            <AnimatedContent distance={18} duration={0.5}>
              <section id="90-10" className="space-y-4">
                <h2 className="flex items-center gap-2 text-2xl font-medium tracking-[-0.03em]">
                  <ShieldCheck className="size-5 text-primary" /> 4. The 90/10 Anti-Shadowban Formula
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Before drafting any Reddit reply, Velosig inspects{" "}
                  <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">/r/&#123;subreddit&#125;/about.json</code>{" "}
                  to detect link bans, self-promotion bans, and minimum karma rules.
                </p>
                <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
                  <li><strong>90% Value:</strong> Concrete, actionable technical advice answering the poster&apos;s exact problem.</li>
                  <li><strong>10% Disclosure:</strong> Soft, transparent mention—automatically omitted if the community bans self-promotion.</li>
                  <li><strong>Zero Auto-Posting:</strong> Velosig never auto-posts or auto-DMs without explicit human approval.</li>
                </ul>
              </section>
            </AnimatedContent>

            <AnimatedContent distance={18} duration={0.5}>
              <section id="pipelines" className="space-y-4">
                <h2 className="flex items-center gap-2 text-2xl font-medium tracking-[-0.03em]">
                  <GitBranch className="size-5 text-primary" /> 5. Automated Pipelines &amp; Step 2 Drip
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Configure pipelines on{" "}
                  <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">/pipelines</code>{" "}
                  with a minimum score threshold (e.g., 80). Choose <strong>Human-in-the-Loop</strong> for 1-click review or{" "}
                  <strong>Autonomous Auto-Pilot</strong> to dispatch verified company emails via Resend or SendGrid. Enable{" "}
                  <strong>Step 2 Drip</strong> to send a polite follow-up after 1–14 days—automatically aborted if the lead replies.
                </p>
              </section>
            </AnimatedContent>

            <AnimatedContent distance={18} duration={0.5}>
              <section id="byok" className="space-y-4">
                <h2 className="flex items-center gap-2 text-2xl font-medium tracking-[-0.03em]">
                  <KeyRound className="size-5 text-primary" /> 6. BYOK AI Models &amp; Email Verification
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Connect your own API key in Marketplace for <strong>OpenAI</strong>, <strong>Google Gemini</strong>,{" "}
                  <strong>Cerebras</strong>, <strong>Groq</strong>, or <strong>OpenRouter</strong>. Keys are encrypted at rest with AES-256-GCM and fall back cleanly to platform models if a provider fails. Email enrichment extracts only from public pages and verifies MX, disposable, and role rules without guessing.
                </p>
              </section>
            </AnimatedContent>

            <AnimatedContent distance={18} duration={0.5}>
              <section id="webhooks" className="space-y-4">
                <h2 className="flex items-center gap-2 text-2xl font-medium tracking-[-0.03em]">
                  <Webhook className="size-5 text-primary" /> 7. Inbound Reply Webhooks
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Point your Resend or SendGrid Inbound Parse webhook to:
                </p>
                <div className="rounded-xl border border-border bg-card p-4 font-mono text-xs text-primary">
                  POST /api/webhooks/outreach/reply
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Velosig correlates the sender email or{" "}
                  <code className="rounded bg-secondary px-1 py-0.5">remoteMessageId</code>, updates the lead status to{" "}
                  <strong>Replied</strong>, logs the timestamp in the Outreach Audit Trail, cancels any pending drip, and dispatches urgent Telegram/Slack alerts.
                </p>
              </section>
            </AnimatedContent>

            <VelosigSpotlightCard className="flex flex-wrap items-center justify-between gap-4 !border-primary/30 p-6">
              <div>
                <h3 className="text-base font-medium tracking-[-0.02em]">Ready to launch your first radar?</h3>
                <p className="mt-1 text-sm text-muted-foreground">Start with 2 free searches per day—no credit card required.</p>
              </div>
              <Link
                href={user ? "/dashboard" : "/sign-up"}
                className="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                {user ? "Open Dashboard" : "Get Started"} <ArrowRight className="size-3.5" />
              </Link>
            </VelosigSpotlightCard>
          </div>
        </div>
      </main>

      <SaasFooter />
    </div>
  );
}
