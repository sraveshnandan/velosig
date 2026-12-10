"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { VelosigLogoStrip } from "@/components/app/velosig-bits";
import { IntegrationsHubSection } from "@/components/app/integrations-hub";
import { CustomersSection, PrivacySection } from "@/components/app/privacy-customers";
import { PricingSection } from "@/components/app/pricing-section";
import { FaqSection } from "@/components/app/faq-section";
import type { StageLinkState } from "@/components/app/genai-stage";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const AuroraCanvas = dynamic(
  () => import("@/components/app/genai-stage").then((m) => m.AuroraCanvas),
  { ssr: false }
);

const MacBook3DStage = dynamic(
  () => import("@/components/app/genai-stage").then((m) => m.MacBook3DStage),
  { ssr: false }
);

const ProGiftWidget = dynamic(
  () => import("@/components/app/pro-gift-widget").then((m) => m.ProGiftWidget),
  { ssr: false }
);

const WORKSPACE_STEPS = [
  {
    num: 1,
    title: "Draft 90/10 in your own voice",
    desc: "Give Velosig one business URL. It checks subreddit rules and drafts 90% helpful, 10% context-aware replies that never sound like spam.",
  },
  {
    num: 2,
    title: "Capture competitor post engagers",
    desc: "Track competitor launches and pricing threads per business workspace—turning active commenters into warm, scored leads.",
  },
  {
    num: 3,
    title: "De-anonymize & verify every email",
    desc: "Trace social handles through GitHub, bios, and official /team pages with MX and disposable-domain checks. Zero guessed emails.",
  },
  {
    num: 4,
    title: "Hand over the routine sweeps",
    desc: "Set recurring schedules once. Daily radar runs, Slack alerts, and Step 2 drip follow-ups run automatically while you approve.",
  },
];

const DRAFT_TONES = {
  value: {
    label: "Value-First",
    subject: "Re: Cold email open rates dropping across 3 domains",
    body: "Marcus — saw your note on deliverability dropping. Switching to live social intent triggers raised our reply rate from 1.4% to 18% without increasing send volume. Happy to share the exact scoring rubric.",
  },
  direct: {
    label: "Direct",
    subject: "Intent-based pipeline vs. 3-domain cold email",
    body: "Marcus, we solved the exact same domain burn by monitoring Reddit & X buying threads in real time and verifying /team emails via MX before sending.",
  },
  safe: {
    label: "Subreddit-Safe",
    subject: "How we catch high-intent threads (no links)",
    body: "We filter for pricing-complaint and alternative-seeking posts, score urgency 0–100, and draft plain-text technical answers that respect community rules.",
  },
} as const;

const LAYERS = [
  {
    num: 1,
    plate: "Public Signals",
    title: "Connect your business URL",
    desc: "Point Velosig at your website. It extracts your ICP, buyer pain points, and target modes (Individuals, Startups, or Enterprise).",
  },
  {
    num: 2,
    plate: "De-Anon & MX Index",
    title: "Qualify & enrich in plain language",
    desc: "Ask the Velosig Assistant or run Quick / Cloud Computer Deep Search to score intent 0–100 and verify decision-maker emails.",
  },
  {
    num: 3,
    plate: "Human-Approved Draft",
    title: "Review, approve, and sync",
    desc: "Approve 90/10 drafts or X DMs, fire Slack/Telegram alerts on ≥80 scores, and sync 1-click to Smartlead, Instantly, or HubSpot.",
  },
];

const GENAI_THEME_VARS = {
  "--background": "#030605",
  "--foreground": "#f2f4f3",
  "--card": "#121614",
  "--card-foreground": "#f2f4f3",
  "--muted": "#0b0f0d",
  "--muted-foreground": "#9da3a0",
  "--secondary": "#101614",
  "--secondary-foreground": "#f2f4f3",
  "--border": "rgba(255, 255, 255, 0.13)",
  "--primary": "#52e5ab",
  "--primary-foreground": "#0a0b0b",
  "--accent": "#52e5ab",
  "--accent-soft": "#0c2a20",
  "--accent-ink": "#7eedc2",
  "--stage-floor": "#030605",
  "--stage-base": "#030806",
  "--stage-mid": "#073526",
  "--stage-glow": "#0d674e",
  "--stage-haze": "#9aeccd",
  "--stage-accent": "#52e5ab",
  "--stage-streak": "#6ff0c2",
  "--stage-core": "#ffffff",
  "--stage-word-from": "#31b98a",
  "--stage-word-to": "#0a4435",
  "--night-accent": "#52e5ab",
  "--night-base": "#030806",
  "--night-mid": "#073526",
  "--night-glow": "#0d674e",
  "--night-haze": "#9aeccd",
} as CSSProperties;

const subscribeReducedMotion = (cb: () => void) => {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const getReducedMotionSnapshot = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const getReducedMotionServerSnapshot = () => false;

const DESKTOP_SHOWCASE_QUERY = "(min-width: 1024px) and (min-height: 660px)";
const subscribeDesktopShowcase = (cb: () => void) => {
  const mq = window.matchMedia(DESKTOP_SHOWCASE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const getDesktopShowcaseSnapshot = () =>
  window.matchMedia(DESKTOP_SHOWCASE_QUERY).matches;
const getDesktopShowcaseServerSnapshot = () => true;

const CYLINDER_TRANSFORM = "translate3d(0, 0, -420px) rotateX(var(--turn)) translate3d(0, 0, 420px)";
const veilOpacityFor = (delta: number) => Math.min(0.52 * Math.abs(delta), 0.78);

export function LandingPage({
  signedIn = false,
  isPro = false,
  hasRequestedPro = false,
}: {
  signedIn?: boolean;
  isPro?: boolean;
  hasRequestedPro?: boolean;
}) {
  const heroRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLElement>(null);
  const productRef = useRef<HTMLElement>(null);
  const layersRef = useRef<HTMLElement>(null);
  const layersStackRef = useRef<HTMLDivElement>(null);
  const showcaseCardsRef = useRef<Array<HTMLDivElement | null>>([]);
  const showcaseVeilsRef = useRef<Array<HTMLDivElement | null>>([]);
  const heroLink = useRef<StageLinkState>({ progress: 0, originX: -1, originY: -1 });
  const closeLink = useRef<StageLinkState>({ progress: 1, originX: -1, originY: -1 });
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );
  const isDesktopShowcase =
    useSyncExternalStore(
      subscribeDesktopShowcase,
      getDesktopShowcaseSnapshot,
      getDesktopShowcaseServerSnapshot
    ) && !reducedMotion;
  const [activeStep, setActiveStep] = useState(0);
  const [tone, setTone] = useState<keyof typeof DRAFT_TONES>("value");
  const [activeLayer, setActiveLayer] = useState(0);
  const [routineStates, setRoutineStates] = useState([true, true, false]);

  useEffect(() => {
    const section = productRef.current;
    if (!section || !isDesktopShowcase) return;

    const maxIdx = WORKSPACE_STEPS.length - 1;
    let target = 0;
    let current = 0;
    let rafId = 0;
    let lastFrame = 0;
    let lastScrollTime = 0;
    let initialized = false;

    const apply = () => {
      showcaseCardsRef.current.forEach((card, idx) => {
        if (!card) return;
        const delta = idx - current;
        card.style.visibility = Math.abs(delta) > 1.45 ? "hidden" : "visible";
        card.style.setProperty("--turn", `${(-(62 * delta)).toFixed(2)}deg`);
        const veil = showcaseVeilsRef.current[idx];
        if (veil) {
          veil.style.opacity = veilOpacityFor(delta).toFixed(3);
        }
      });
      setActiveStep(Math.round(current));
    };

    const tick = (now: number) => {
      const dt = Math.min(now - lastFrame, 50);
      lastFrame = now;
      const idle = now - lastScrollTime > 140;
      const goal = idle ? Math.round(target) : target;
      const diff = goal - current;

      if (Math.abs(diff) < 8e-4) {
        current = goal;
        apply();
        if (idle) {
          rafId = 0;
          return;
        }
      } else {
        current += diff * (1 - Math.exp(-dt / 120));
        apply();
      }
      rafId = requestAnimationFrame(tick);
    };

    const onScroll = () => {
      const rect = section.getBoundingClientRect();
      const range = Math.max(section.offsetHeight - window.innerHeight, 1);
      const progress = Math.min(Math.max(-rect.top / range, 0), 1);
      const scaled = progress * maxIdx;
      const base = Math.min(Math.floor(scaled), maxIdx - 1);
      const u = Math.min(Math.max((scaled - base - 0.24) / 0.52, 0), 1);
      const nextTarget = base + u * u * (3 - 2 * u);

      if (!initialized) {
        initialized = true;
        target = nextTarget;
        current = Math.round(nextTarget);
        apply();
        return;
      }

      if (nextTarget !== target) {
        target = nextTarget;
        lastScrollTime = performance.now();
        if (!rafId) {
          lastFrame = lastScrollTime;
          rafId = requestAnimationFrame(tick);
        }
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(rafId);
    };
  }, [isDesktopShowcase]);

  const scrollToShowcaseStep = (idx: number) => {
    const section = productRef.current;
    if (!section || !isDesktopShowcase) {
      setActiveStep(idx);
      return;
    }
    const top = section.getBoundingClientRect().top + window.scrollY;
    const range = Math.max(section.offsetHeight - window.innerHeight, 1);
    window.scrollTo({
      top: top + (idx / (WORKSPACE_STEPS.length - 1)) * range,
      behavior: "smooth",
    });
  };

  useEffect(() => {
    const section = layersRef.current;
    const stack = layersStackRef.current;
    if (!section || !stack || !isDesktopShowcase) return;

    const onScroll = () => {
      const rect = section.getBoundingClientRect();
      const range = Math.max(section.offsetHeight - window.innerHeight, 1);
      const progress = Math.min(Math.max(-rect.top / range, 0), 1);
      const t = Math.min(Math.max(progress / 0.55, 0), 1);
      stack.style.setProperty("--lift", (t * t * (3 - 2 * t)).toFixed(3));
      stack.style.setProperty("--turn", progress.toFixed(3));
      setActiveLayer(Math.min(LAYERS.length - 1, Math.floor(3.1 * progress)));
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [isDesktopShowcase]);

  const scrollToLayerStep = (idx: number) => {
    const section = layersRef.current;
    if (!section || !isDesktopShowcase) {
      setActiveLayer(idx);
      return;
    }
    const top = section.getBoundingClientRect().top + window.scrollY;
    const range = Math.max(section.offsetHeight - window.innerHeight, 1);
    const targetP = idx === 0 ? 0.1 : idx === 1 ? 0.48 : 0.85;
    window.scrollTo({
      top: top + targetP * range,
      behavior: "smooth",
    });
  };

  const currentTone = DRAFT_TONES[tone];

  return (
    <div
      id="top"
      style={GENAI_THEME_VARS}
      className="dark min-h-screen overflow-x-clip bg-[#030605] text-[#f2f4f3] selection:bg-[#52e5ab]/25"
    >
      <SaasNavbar signedIn={signedIn} />

      <main id="main-content">
        {/* 1. GENAI-EXACT HERO + THREE.JS 3D MACBOOK PRO SCROLL STAGE */}
        <section
          ref={heroRef}
          id="stage"
          data-stage="true"
          aria-labelledby="hero-title"
          className={cn(
            "group/stage relative bg-[var(--stage-floor)] text-white",
            reducedMotion ? "min-h-[100svh]" : "h-[220svh] data-[scene=unavailable]:h-auto"
          )}
        >
          <div className={cn("overflow-hidden", reducedMotion ? "relative min-h-[100svh]" : "sticky top-0 h-svh min-h-[560px]")}>
            <AuroraCanvas link={heroLink} reducedMotion={reducedMotion} />

            {/* Giant Gradient Wordmark rising behind opening MacBook lid */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 bg-gradient-to-b from-[var(--stage-word-from)] to-[var(--stage-word-to)] bg-clip-text leading-none font-medium tracking-[-0.045em] whitespace-nowrap text-transparent select-none"
              style={{
                fontSize: "calc(var(--lid-w, 0px) * 0.305)",
                opacity: "calc(var(--word, 0) * 0.9)",
                transform:
                  "translate3d(calc(var(--lid-x, 50vw) - 50%), calc(var(--lid-y, 100vh) - 100% + var(--word-sink, 0.4) * 1em), 0)",
              }}
            >
              Velosig
            </div>

            <MacBook3DStage sectionRef={heroRef} link={heroLink} mode="open" reducedMotion={reducedMotion} />

            {/* Bottom fade into obsidian sheet */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0"
              style={{
                top: "var(--fade-from, 100%)",
                opacity: "var(--fade, 0)",
                background:
                  "linear-gradient(to bottom, transparent, color-mix(in srgb, var(--stage-floor) 30%, transparent) calc(var(--fade-span, 120px) * 0.3), color-mix(in srgb, var(--stage-floor) 74%, transparent) calc(var(--fade-span, 120px) * 0.64), var(--stage-floor) var(--fade-span, 120px))",
              }}
            />

            {/* Deck action pill revealed when MacBook opens */}
            <div
              className="invisible absolute left-1/2 flex -translate-x-1/2 -translate-y-1/2 group-data-[open]/stage:visible"
              style={{ top: "var(--deck-y, 86%)", opacity: "var(--watch, 0)" }}
            >
              <Link href={signedIn ? "/dashboard" : "/sign-up"}>
                <Button className="h-11 rounded-full bg-[#52e5ab] px-6 text-sm font-semibold text-[#0a0b0b] shadow-lg shadow-[#52e5ab]/20 hover:bg-[#6ff0c2]">
                  {signedIn ? "Open Live Radar" : "Start Free Trial"}
                  <ArrowRight className="ml-1.5 size-4" />
                </Button>
              </Link>
            </div>
          </div>

          {/* Hero Copy Overlay */}
          <div
            className={cn(
              "z-10 flex flex-col items-center px-5 text-center pointer-events-none",
              reducedMotion ? "relative pt-24 pb-16" : "absolute inset-x-0 top-0 pt-24 sm:pt-32"
            )}
            style={{ opacity: "var(--copy, 1)" }}
          >
            <h1
              id="hero-title"
              className="mx-auto max-w-3xl text-4xl font-medium tracking-[-0.035em] text-white sm:text-[56px] sm:leading-[1.06]"
            >
              What would you close if every buying signal found you first?
            </h1>

            <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-[#9da3a0] sm:text-base">
              Velosig discovers high-intent buyers, target companies, and competitor post engagers—with every email verified and every draft linked to its source.
            </p>

            <div className="pointer-events-auto mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href={signedIn ? "/dashboard" : "/sign-up"}>
                <Button size="lg" className="h-12 rounded-full bg-[#52e5ab] px-7 text-sm font-semibold text-[#0a0b0b] hover:bg-[#6ff0c2]">
                  {signedIn ? "Open Dashboard" : "Start your free trial"}
                  <ArrowRight className="ml-1.5 size-4" />
                </Button>
              </Link>
              <a href="#product">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-full border-white/15 bg-white/[0.06] px-6 text-sm text-white backdrop-blur-md hover:bg-white/[0.12]"
                >
                  See it in action
                </Button>
              </a>
            </div>

            {!reducedMotion && (
              <p
                className="mt-10 flex items-center gap-2 text-[13px] text-white/70 group-data-[scene=unavailable]/stage:hidden"
                style={{ opacity: "var(--hint, 1)" }}
              >
                <span>Scroll</span>
                <ArrowDown className="size-3.5 text-[#52e5ab]" />
                <span>to open</span>
              </p>
            )}
          </div>
        </section>

        {/* OVERLAPPING ROUNDED OBSIDIAN SHEET (matches rbp-genai-template) */}
        <div className="relative z-10 -mt-10 rounded-[40px] bg-[#030605]">
        {/* 2. TRUSTED BY / SUPPORTED ECOSYSTEM MARQUEE */}
        <section className="pt-16 pb-20 sm:pt-20 sm:pb-28">
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
            <p className="mb-5 text-center text-xs font-medium text-muted-foreground">
              Growth teams capture buying signals &amp; sync leads across these platforms in Velosig
            </p>
            <VelosigLogoStrip />
          </div>
        </section>

        {/* 3. STICKY 4-STEP INTERACTIVE WORKSPACE (#product / #simulation / #pipelines) */}
        {(() => {
          const cardTitles = ["Draft", "Competitor Engagers", "Verified Sources", "Routines"];
          const renderCard = (cardIdx: number) => (
            <div className="flex h-full min-w-0 flex-col overflow-hidden rounded-[26px] border border-white/[0.11] bg-[#0b100e] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
              <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-white/15" />
                    <span className="size-2 rounded-full bg-white/15" />
                    <span className="size-2 rounded-full bg-white/15" />
                  </div>
                  <span className="text-xs font-medium text-white/60">
                    {cardTitles[cardIdx]}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[#52e5ab]/80">
                  {cardIdx === 0 && "90/10 Mode"}
                  {cardIdx === 1 && "Live Monitor"}
                  {cardIdx === 2 && "0 Guessed Emails"}
                  {cardIdx === 3 && "Auto-Pilot"}
                </span>
              </div>

              {cardIdx === 0 && (
                <div className="flex flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.09] bg-white/[0.03] px-3.5 py-2.5">
                    <span className="text-xs text-white/80">
                      Draft a 90/10 reply for r/SaaS deliverability thread
                    </span>
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#52e5ab] text-[#0a0b0b]">
                      <ArrowRight className="size-3.5 -rotate-90" />
                    </span>
                  </div>

                  <div className="space-y-2.5 text-left">
                    <div className="text-xs font-semibold text-white">
                      Subject: {currentTone.subject}
                    </div>
                    <p className="text-xs leading-relaxed text-[#9da3a0]">
                      {currentTone.body}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2" aria-label="Tone">
                    {(Object.keys(DRAFT_TONES) as Array<keyof typeof DRAFT_TONES>).map((key) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={tone === key}
                        onClick={() => setTone(key)}
                        className={cn(
                          "rounded-full border px-3.5 py-1 text-xs font-medium transition-colors",
                          tone === key
                            ? "border-white bg-white text-[#0a0b0b]"
                            : "border-white/12 bg-white/[0.03] text-white/55 hover:text-white"
                        )}
                      >
                        {DRAFT_TONES[key].label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {cardIdx === 1 && (
                <div className="flex flex-1 flex-col justify-center gap-4 p-5 sm:p-6">
                  <div className="space-y-2">
                    {[
                      { title: "r/SaaS · Competitor pricing thread", meta: "42 engagers" },
                      { title: "X · @competitor launch replies", meta: "19 buyers" },
                      { title: "GitHub · Self-host migration issues", meta: "11 teams" },
                    ].map((src) => (
                      <div
                        key={src.title}
                        className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5 text-xs"
                      >
                        <span className="font-medium text-white/85">{src.title}</span>
                        <span className="font-mono text-[11px] text-[#9da3a0]">{src.meta}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 border-t border-white/[0.07] pt-3 text-xs">
                    {[
                      { n: "1", text: "Priya Nair asked about webhook limits on competitor launch." },
                      { n: "2", text: "Marcus Vance evaluating alternatives after 3-domain burn." },
                      { n: "3", text: "FinScale team opened two migration threads this week." },
                    ].map((item) => (
                      <div key={item.n} className="flex items-center gap-2.5 text-[#9da3a0]">
                        <span className="grid size-4 shrink-0 place-items-center rounded bg-white/[0.08] font-mono text-[10px] text-white/80">
                          {item.n}
                        </span>
                        <span className="truncate">{item.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {cardIdx === 2 && (
                <div className="flex flex-1 flex-col justify-center gap-4 p-5 sm:p-6">
                  <div className="flex justify-end">
                    <div className="rounded-[20px] rounded-br-md bg-[#f2f4f3] px-4 py-2.5 text-xs font-medium text-[#030605]">
                      Which engagers have verified /team emails?
                    </div>
                  </div>

                  <div className="max-w-[94%] rounded-[20px] rounded-bl-md bg-white/[0.04] px-4 py-3.5 text-xs leading-relaxed text-[#9da3a0]">
                    <p>
                      3 decision-makers matched via official <span className="text-white">/team</span> pages and live MX records. Zero guessed or disposable addresses.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-white/[0.06] px-3 py-1 font-mono text-[11px] text-white/85">
                        marcus@apexmedia.agency · MX OK
                      </span>
                      <span className="rounded-full bg-white/[0.06] px-3 py-1 font-mono text-[11px] text-white/85">
                        priya@stackpulse.ai · /team
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {cardIdx === 3 && (
                <div className="flex flex-1 flex-col justify-center gap-2.5 p-5 sm:p-6">
                  {[
                    { title: "Daily Intent Radar Sweep", schedule: "Every day at 09:00 UTC" },
                    { title: "Competitor Post Engager Watch", schedule: "Every 2 hours · Business-scoped" },
                    { title: "Step 2 Drip Follow-Up", schedule: "Auto-cancels on inbound reply" },
                  ].map((item, i) => (
                    <div
                      key={item.title}
                      className="flex items-center justify-between rounded-2xl bg-white/[0.03] px-4 py-3.5"
                    >
                      <div>
                        <div className="text-xs font-medium text-white">{item.title}</div>
                        <div className="mt-0.5 text-[11px] text-[#9da3a0]">{item.schedule}</div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={routineStates[i]}
                        aria-label={item.title}
                        onClick={() =>
                          setRoutineStates((prev) => prev.map((v, idx) => (idx === i ? !v : v)))
                        }
                        className={cn(
                          "relative h-5 w-9 rounded-full transition-colors",
                          routineStates[i] ? "bg-[#52e5ab]" : "bg-white/15"
                        )}
                      >
                        <span
                          className={cn(
                            "block size-3.5 rounded-full bg-[#030605] transition-transform",
                            routineStates[i] ? "translate-x-4.5" : "translate-x-1"
                          )}
                        />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );

          if (isDesktopShowcase) {
            return (
              <section
                ref={productRef}
                id="product"
                aria-labelledby="product-title"
                className="relative"
                style={{ height: `${70 * WORKSPACE_STEPS.length + 60}svh` }}
              >
                <div id="simulation" />
                <div id="pipelines" />
                <div className="sticky top-0 flex h-svh items-center overflow-hidden">
                  <div className="mx-auto grid w-full max-w-[1160px] grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-center gap-14 px-6 xl:gap-20">
                    <div>
                      <h2
                        id="product-title"
                        className="text-4xl font-medium tracking-[-0.03em] leading-[1.12] text-[#f2f4f3]"
                      >
                        One workspace for the outbound that slows you down
                      </h2>

                      <ol className="mt-10 flex flex-col xl:mt-12">
                        {WORKSPACE_STEPS.map((step, idx) => {
                          const isActive = activeStep === idx;
                          return (
                            <li key={step.num}>
                              <button
                                type="button"
                                aria-current={isActive ? "step" : undefined}
                                onClick={() => scrollToShowcaseStep(idx)}
                                className="group w-full cursor-pointer rounded-2xl py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#52e5ab]"
                              >
                                <span className="flex items-baseline gap-4">
                                  <span
                                    className={cn(
                                      "w-5 text-sm tabular-nums transition-colors duration-500",
                                      isActive ? "text-[#52e5ab]" : "text-white/30"
                                    )}
                                  >
                                    {step.num}
                                  </span>
                                  <span
                                    className={cn(
                                      "text-[1.375rem] leading-tight tracking-[-0.02em] transition-colors duration-500 xl:text-2xl",
                                      isActive ? "text-white" : "text-white/35 group-hover:text-white/70"
                                    )}
                                  >
                                    {step.title}
                                  </span>
                                </span>
                                <span
                                  className={cn(
                                    "grid transition-[grid-template-rows,opacity] duration-500 ease-out",
                                    isActive ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                                  )}
                                >
                                  <span className="overflow-hidden">
                                    <span className="block max-w-[40ch] pt-2.5 pl-9 text-[15px] leading-relaxed text-pretty text-[#9da3a0]">
                                      {step.desc}
                                    </span>
                                  </span>
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ol>
                    </div>

                    {/* 3D Scroll-Driven Cylinder Carousel */}
                    <div className="relative h-svh [perspective:1100px]">
                      {WORKSPACE_STEPS.map((step, idx) => (
                        <div
                          key={step.num}
                          ref={(el) => {
                            showcaseCardsRef.current[idx] = el;
                          }}
                          inert={idx !== activeStep}
                          className="absolute inset-x-0 top-1/2 [backface-visibility:hidden]"
                          style={
                            {
                              "--turn": `${-(62 * idx)}deg`,
                              height: 450,
                              marginTop: -225,
                              transform: CYLINDER_TRANSFORM,
                              visibility: idx > 1.45 ? "hidden" : "visible",
                            } as CSSProperties
                          }
                        >
                          {renderCard(idx)}
                          <div
                            ref={(el) => {
                              showcaseVeilsRef.current[idx] = el;
                            }}
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-[26px] bg-[#030605]"
                            style={{ opacity: veilOpacityFor(idx) }}
                          />
                        </div>
                      ))}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-[8svh] bg-gradient-to-b from-[#030605] to-transparent"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[8svh] bg-gradient-to-t from-[#030605] to-transparent"
                      />
                    </div>
                  </div>
                </div>
              </section>
            );
          }

          return (
            <section ref={productRef} id="product" aria-labelledby="product-title" className="scroll-mt-24 py-20 sm:py-28">
              <div id="simulation" />
              <div id="pipelines" />
              <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
                <h2
                  id="product-title"
                  className="max-w-[17ch] text-3xl font-medium tracking-[-0.03em] text-[#f2f4f3] sm:text-4xl"
                >
                  One workspace for the outbound that slows you down
                </h2>
                <ul className="mt-12 grid gap-x-5 gap-y-12 sm:mt-16 sm:grid-cols-2">
                  {WORKSPACE_STEPS.map((step, idx) => (
                    <li key={step.num} className="min-w-0">
                      <div className="h-[380px] min-w-0">{renderCard(idx)}</div>
                      <h3 className="mt-6 text-xl leading-tight font-medium tracking-[-0.02em] text-white">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#9da3a0]">{step.desc}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          );
        })()}

        {/* 4. 3-LAYER ISOMETRIC ARCHITECTURE (#how-it-works / #copilot) */}
        {(() => {
          const renderPlateVisual = (idx: number) => {
            if (idx === 0) {
              return (
                <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
                  {Array.from({ length: 8 }, (_, i) => (
                    <span
                      key={i}
                      className={cn(
                        "h-12 rounded-xl sm:h-14",
                        i === 1 || i === 6 ? "bg-[#52e5ab]/30" : "bg-white/[0.07]"
                      )}
                    />
                  ))}
                </div>
              );
            }
            if (idx === 1) {
              const nodes: Array<[number, number]> = [
                [18, 22],
                [48, 36],
                [74, 24],
                [28, 66],
                [62, 68],
                [82, 54],
              ];
              return (
                <div className="relative h-[62%]">
                  <div className="absolute inset-0 bg-[radial-gradient(circle,rgba(242,244,243,0.9)_1px,transparent_1.6px)] [background-size:20px_20px] opacity-25" />
                  {nodes.map(([lx, ty]) => (
                    <span
                      key={`${lx}-${ty}`}
                      className="absolute size-2 rounded-full bg-[#52e5ab] shadow-[0_0_14px_2px_#52e5ab]"
                      style={{ left: `${lx}%`, top: `${ty}%` }}
                    />
                  ))}
                </div>
              );
            }
            return (
              <div className="flex flex-col gap-3">
                <span className="h-3 w-2/5 rounded-full bg-[#52e5ab]/75" />
                <span className="h-2.5 w-full rounded-full bg-white/10" />
                <span className="h-2.5 w-11/12 rounded-full bg-white/10" />
                <span className="h-2.5 w-4/5 rounded-full bg-white/10" />
                <span className="h-2.5 w-full rounded-full bg-white/10" />
                <span className="h-2.5 w-3/5 rounded-full bg-white/10" />
              </div>
            );
          };

          const stackVisual = (
            <div className="relative h-[430px] w-full [perspective:2000px] sm:h-[520px] lg:h-[580px]">
              <div
                ref={layersStackRef}
                className="absolute top-[62%] left-1/2 h-[230px] w-[300px] [transform-style:preserve-3d] sm:h-[290px] sm:w-[400px]"
                style={
                  {
                    "--lift": isDesktopShowcase ? 0 : 1,
                    transform:
                      "translate(-50%, -50%) rotateX(58deg) rotateZ(calc(-42deg + var(--turn, 0.5) * 14deg))",
                  } as CSSProperties
                }
              >
                {LAYERS.map((layer, idx) => {
                  const isActive = !isDesktopShowcase || activeLayer === idx;
                  return (
                    <div
                      key={layer.num}
                      className={cn(
                        "absolute inset-0 rounded-[30px] border bg-[#111513]/90 p-5 transition-[border-color,box-shadow] duration-700 sm:p-6",
                        isActive
                          ? "border-[#52e5ab]/55 shadow-[0_0_70px_-18px_#52e5ab]"
                          : "border-white/10"
                      )}
                      style={{
                        transform: `translateZ(calc(var(--lift) * ${150 * idx}px))`,
                      }}
                    >
                      {renderPlateVisual(idx)}
                      <span className="absolute bottom-4 left-5 text-sm font-medium text-[#f2f4f3] sm:bottom-5 sm:left-6">
                        {layer.plate}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );

          const stepsList = (
            <div>
              <h2
                id="steps-title"
                className="max-w-[15ch] text-4xl font-medium tracking-[-0.03em] leading-[1.12] text-[#f2f4f3]"
              >
                Three layers between a buying signal and booked pipeline
              </h2>
              <ol className="mt-10 flex flex-col gap-7 sm:mt-12">
                {LAYERS.map((layer, idx) => {
                  const isActive = activeLayer === idx;
                  return (
                    <li
                      key={layer.num}
                      className={cn(
                        "flex gap-5 transition-opacity duration-500",
                        isDesktopShowcase && !isActive && "opacity-35"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => scrollToLayerStep(idx)}
                        className="flex w-full cursor-pointer gap-5 text-left focus:outline-none"
                      >
                        <span
                          className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-full text-sm tabular-nums transition-colors duration-500",
                            isDesktopShowcase && isActive
                              ? "bg-[#52e5ab] text-[#0a0b0b]"
                              : "bg-[#111513] text-[#f2f4f3]"
                          )}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <h3 className="text-xl leading-9 font-medium tracking-[-0.02em] text-white">
                            {layer.title}
                          </h3>
                          <p className="mt-1 max-w-[40ch] text-[15px] leading-relaxed text-pretty text-[#9da3a0]">
                            {layer.desc}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          );

          if (isDesktopShowcase) {
            return (
              <section
                ref={layersRef}
                id="how-it-works"
                aria-labelledby="steps-title"
                className="relative h-[250svh]"
              >
                <div id="copilot" />
                <div className="sticky top-0 flex h-svh items-center overflow-hidden">
                  <div className="mx-auto grid w-full max-w-[1160px] grid-cols-2 items-center gap-14 px-6">
                    {stackVisual}
                    {stepsList}
                  </div>
                </div>
              </section>
            );
          }

          return (
            <section
              ref={layersRef}
              id="how-it-works"
              aria-labelledby="steps-title"
              className="scroll-mt-24 pb-24 sm:pb-36"
            >
              <div id="copilot" />
              <div className="mx-auto grid max-w-[1160px] items-center gap-6 px-4 sm:px-6 lg:grid-cols-2 lg:gap-14">
                {stackVisual}
                {stepsList}
              </div>
            </section>
          );
        })()}

        {/* 5. RADIAL INTEGRATIONS HUB (#integrations / #channels) */}
        <IntegrationsHubSection reducedMotion={reducedMotion} />

        {/* 6. PRIVACY & SECURITY (#privacy / #security) + TESTIMONIALS (#customers) */}
        <PrivacySection reducedMotion={reducedMotion} />
        <CustomersSection reducedMotion={reducedMotion} />

        {/* 7. 3-TIER PRICING WITH EMERALD PRO CARD (#pricing) */}
        <PricingSection signedIn={signedIn} isPro={isPro} reducedMotion={reducedMotion} />

        {/* 8. ACCORDION FAQ + LIVE GEMINI AI ASKER (#faq) */}
        <FaqSection reducedMotion={reducedMotion} />
        </div>

        {/* 9. CLOSING LAPTOP CTA (#get-started, mode="close") */}
        <section
          ref={closeRef}
          id="get-started"
          data-stage="true"
          className={cn(
            "group/stage relative -mt-10 bg-[var(--stage-floor)] text-white",
            reducedMotion ? "min-h-[100svh]" : "h-[200svh] data-[scene=unavailable]:h-auto"
          )}
        >
          <div className={cn("overflow-hidden", reducedMotion ? "relative min-h-[100svh]" : "sticky top-0 h-svh min-h-[560px]")}>
            <AuroraCanvas link={closeLink} reducedMotion={reducedMotion} />

            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 bg-gradient-to-b from-[var(--stage-word-from)] to-[var(--stage-word-to)] bg-clip-text leading-none font-medium tracking-[-0.045em] whitespace-nowrap text-transparent select-none"
              style={{
                fontSize: "calc(var(--lid-w, 0px) * 0.305)",
                opacity: "calc(var(--word, 0) * 0.9)",
                transform:
                  "translate3d(calc(var(--lid-x, 50vw) - 50%), calc(var(--lid-y, 100vh) - 100% + var(--word-sink, 0.4) * 1em), 0)",
              }}
            >
              Velosig
            </div>

            <MacBook3DStage sectionRef={closeRef} link={closeLink} mode="close" reducedMotion={reducedMotion} />

            <div
              className={cn(
                "z-10 flex flex-col items-center px-5 text-center",
                reducedMotion
                  ? "relative pt-24 pb-20"
                  : "pointer-events-none group-data-[copy=hidden]/stage:invisible absolute inset-0 justify-center"
              )}
              style={reducedMotion ? undefined : { opacity: "var(--copy, 1)" }}
            >
              <div className="pointer-events-auto mx-auto max-w-3xl">
                <h2 className="text-3xl font-medium tracking-[-0.03em] text-white sm:text-5xl">
                  Close the laptop with your pipeline already queued.
                </h2>
                <p className="mt-4 text-sm text-[#9da3a0] sm:text-base">
                  Read-only discovery, verified emails, and 90/10 drafts ready for your review.
                </p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  <Link href={signedIn ? "/dashboard" : "/sign-up"}>
                    <Button size="lg" className="h-12 rounded-full bg-[#52e5ab] px-7 text-sm font-semibold text-[#0a0b0b] hover:bg-[#6ff0c2]">
                      {signedIn ? "Open Dashboard" : "Start your free trial"}
                      <ArrowRight className="ml-1.5 size-4" />
                    </Button>
                  </Link>
                  <Link href={signedIn ? "/plans" : "/pricing"}>
                    <Button
                      size="lg"
                      variant="outline"
                      className="h-12 rounded-full border-white/15 bg-white/[0.06] px-6 text-sm text-white backdrop-blur-md hover:bg-white/[0.12]"
                    >
                      {isPro ? "Manage Pro Plan" : "Explore Pro"}
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SaasFooter />
      <ProGiftWidget signedIn={signedIn} isPro={isPro} hasRequestedPro={hasRequestedPro} />
    </div>
  );
}
