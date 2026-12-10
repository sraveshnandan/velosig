import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  EyeOff,
  KeyRound,
  Lock,
  MailCheck,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import AnimatedContent from "@/components/AnimatedContent";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { MarketingHero } from "@/components/app/marketing-hero";
import { VelosigSpotlightCard } from "@/components/app/velosig-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";

const PILLARS = [
  {
    icon: Lock,
    badge: "Cloud Computer",
    title: "Read-only discovery allowlist",
    desc: "Our Cloud Computer browser runs under a strict click allowlist inside Chrome. It can scroll, go back, and expand public replies—and is strictly blocked from clicking Follow, Like, Reply, Connect, Message, or login forms.",
    points: [
      "Zero automated posting, liking, or following",
      "Human-in-the-Loop pause on CAPTCHAs or login walls",
      "Isolated session per workspace",
    ],
  },
  {
    icon: UserCheck,
    badge: "Outreach Guard",
    title: "Human-approved outreach & X DM queue",
    desc: "Every 90/10 community reply, cold email, and X DM is drafted for human review first. Nothing is ever sent without explicit approval—and background tasks cannot approve or send X DMs.",
    points: [
      "Subreddit rule inspection via /about.json",
      "Daily X DM cap & single-message approval",
      "Step 2 drip auto-cancels on inbound reply",
    ],
  },
  {
    icon: KeyRound,
    badge: "BYOK Vault",
    title: "AES-256-GCM encrypted AI keys",
    desc: "Bring your own API keys for OpenAI, Google Gemini, Cerebras, Groq, or OpenRouter. Keys are encrypted at rest with AES-256-GCM and are never returned to the browser.",
    points: [
      "Ciphertext and raw keys never leave the server",
      "Automatic fallback to platform models on error",
      "Replies & errors sanitized to prevent key leakage",
    ],
  },
  {
    icon: MailCheck,
    badge: "Zero Guesswork",
    title: "Verified public B2B enrichment only",
    desc: "Velosig never guesses or fabricates email addresses. Contacts are extracted strictly from public bios, GitHub, and official company /team or /contact pages, then checked for MX and disposable domains.",
    points: [
      "MX record, disposable-domain & role checks",
      "Public-data provenance stored per lead",
      "1-click export with full audit trail",
    ],
  },
];

export const metadata: Metadata = {
  title: "Trust & Security",
  description:
    "Read-only Cloud Computer discovery, human-approved outreach, AES-256-GCM BYOK encryption, and zero-guesswork B2B email verification.",
  alternates: { canonical: "/security" },
};

export default async function SecurityPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground">
      <SaasNavbar signedIn={Boolean(user)} />

      <main className="mx-auto max-w-[1160px] px-4 py-16 sm:px-6 sm:py-24">
        <MarketingHero
          eyebrow="Trust & Security"
          icon={<ShieldCheck className="size-3.5" />}
          title="Built for read-only safety and human control."
          description="Velosig discovers high-intent buyers from public signals without risking your social accounts, domain reputation, or API credentials."
        />

        <div className="mt-14 grid gap-6 md:grid-cols-2">
          {PILLARS.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <AnimatedContent key={pillar.title} distance={20} duration={0.5} delay={idx * 0.06}>
                <VelosigSpotlightCard className="flex h-full flex-col justify-between p-6 sm:p-7">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="grid size-9 place-items-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
                        <Icon className="size-4" />
                      </span>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {pillar.badge}
                      </Badge>
                    </div>
                    <h2 className="mt-5 text-xl font-medium tracking-[-0.02em] text-foreground">{pillar.title}</h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{pillar.desc}</p>
                  </div>

                  <ul className="mt-5 space-y-2 border-t border-border/60 pt-4">
                    {pillar.points.map((pt) => (
                      <li key={pt} className="flex items-center gap-2 text-sm text-foreground/90">
                        <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </VelosigSpotlightCard>
              </AnimatedContent>
            );
          })}
        </div>

        <AnimatedContent distance={18} duration={0.5} className="mt-14">
          <VelosigSpotlightCard className="flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8">
            <div className="flex items-start gap-3">
              <EyeOff className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <h3 className="text-base font-medium tracking-[-0.02em]">Have security or compliance questions?</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Review our Privacy Policy, Terms, or reach out directly to our team.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/privacy">
                <Button variant="outline" size="sm" className="rounded-full">
                  Privacy Policy
                </Button>
              </Link>
              <Link href="/contact">
                <Button size="sm" className="rounded-full">
                  Contact Team
                  <ArrowRight className="ml-1.5 size-3.5" />
                </Button>
              </Link>
            </div>
          </VelosigSpotlightCard>
        </AnimatedContent>
      </main>

      <SaasFooter />
    </div>
  );
}
