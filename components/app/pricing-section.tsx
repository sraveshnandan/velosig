"use client";

import type { CSSProperties } from "react";
import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check } from "lucide-react";
import type { StageLinkState } from "@/components/app/genai-stage";
import { cn } from "@/lib/utils";

const AuroraCanvas = dynamic(
  () => import("@/components/app/genai-stage").then((m) => m.AuroraCanvas),
  { ssr: false }
);

function RollingPrice({
  value,
  direction,
  reducedMotion,
}: {
  value: number | null;
  direction: 1 | -1;
  reducedMotion: boolean;
}) {
  const label = value === null ? "Custom" : `$${value}`;
  return (
    <span className="relative -my-1 inline-flex overflow-hidden py-1">
      <span className="sr-only">{label}</span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={label}
          aria-hidden="true"
          className="inline-block tabular-nums"
          initial={reducedMotion ? false : { y: `${100 * direction}%`, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { y: `${-100 * direction}%`, opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          {label}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function PricingTiltCard({
  children,
  className,
  reducedMotion,
}: {
  children: React.ReactNode;
  className?: string;
  reducedMotion: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="h-full min-w-0 [perspective:1100px]">
      <div
        ref={ref}
        onPointerMove={(e) => {
          const el = ref.current;
          if (!el || reducedMotion || e.pointerType !== "mouse") return;
          const r = el.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width;
          const y = (e.clientY - r.top) / r.height;
          el.style.setProperty("--tilt-x", `${((0.5 - y) * 5).toFixed(2)}deg`);
          el.style.setProperty("--tilt-y", `${((x - 0.5) * 5).toFixed(2)}deg`);
        }}
        onPointerLeave={() => {
          const el = ref.current;
          if (!el) return;
          el.style.setProperty("--tilt-x", "0deg");
          el.style.setProperty("--tilt-y", "0deg");
        }}
        style={
          {
            transform: "rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg))",
          } as CSSProperties
        }
        className={cn(
          "relative grid h-full grid-cols-1 content-start gap-8 overflow-hidden rounded-[28px] border p-5 min-[375px]:p-7 transition-transform duration-300 ease-out sm:p-8 sm:max-lg:grid-cols-2 sm:max-lg:gap-10",
          className
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function PricingSection({
  signedIn,
  isPro,
  reducedMotion,
  showHeading = true,
}: {
  signedIn: boolean;
  isPro: boolean;
  reducedMotion: boolean;
  showHeading?: boolean;
}) {
  const [billing, setBilling] = useState<"yearly" | "monthly">("yearly");
  const auroraLink = useRef<StageLinkState>({ progress: 0.4, originX: -1, originY: -1 });
  const isYearly = billing === "yearly";

  const plans = [
    {
      name: "Free",
      featured: false,
      blurb: "For trying Velosig on your own product.",
      price: { monthly: 0, yearly: 0 },
      unit: null,
      cta: signedIn ? "Open Dashboard" : "Start free",
      href: signedIn ? "/dashboard" : "/sign-up",
      features: [
        "2 searches per day",
        "Up to 5 leads per run",
        "90/10 Help-First drafts",
        "BYOK AI models",
      ],
    },
    {
      name: "Pro",
      featured: true,
      blurb: "For founders & teams scaling intent pipeline.",
      price: { monthly: 49, yearly: 39 },
      unit: "a month",
      cta: isPro ? "Active Pro Plan" : "Request Pro Access",
      href: signedIn ? "/billing" : "/sign-up",
      features: [
        "10 searches per day · up to 100 leads/run",
        "Cloud Computer Deep Search + Co-Pilot",
        "Competitor Post Engager Monitoring",
        "Up to 5 scheduled recurring scans",
        "Slack, Discord and Telegram alerts",
        "Smartlead, Instantly & HubSpot sync",
      ],
    },
    {
      name: "Team",
      featured: false,
      blurb: "For multi-workspace RevOps & agencies.",
      price: { monthly: null, yearly: null },
      unit: "tailored limits",
      cta: "Talk to sales",
      href: "/contact",
      features: [
        "Everything in Pro",
        "Multiple business workspaces",
        "Custom BYOK model routing",
        "Dedicated webhook & CRM setup",
        "Priority support",
      ],
    },
  ];

  return (
    <section id="pricing" aria-labelledby={showHeading ? "pricing-title" : undefined} aria-label={showHeading ? undefined : "Plans"} className="scroll-mt-24 pb-24 sm:pb-36">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        {showHeading && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-x-16">
            <h2
              id="pricing-title"
              className="max-w-[17ch] text-4xl font-medium tracking-[-0.03em] leading-[1.08] text-[#f2f4f3] sm:text-5xl"
            >
              Start free, upgrade when it earns its place
            </h2>
            <p className="max-w-[440px] text-[17px] leading-relaxed text-pretty text-[#9da3a0] lg:pb-1.5">
              Every plan includes verified /team &amp; MX checks and human-approved 90/10 drafts by default.
            </p>
          </div>
        )}

        {/* Billing Toggle */}
        <div className={cn("flex items-center gap-3.5", showHeading ? "mt-10" : "mt-2")}>
          <button
            type="button"
            role="switch"
            aria-checked={isYearly}
            aria-label="Bill yearly"
            onClick={() => setBilling((b) => (b === "yearly" ? "monthly" : "yearly"))}
            className={cn(
              "relative h-6 w-11 cursor-pointer rounded-full transition-colors",
              isYearly ? "bg-[#52e5ab]" : "bg-white/15"
            )}
          >
            <span
              className={cn(
                "block size-4.5 rounded-full bg-[#030605] transition-transform",
                isYearly ? "translate-x-5.5" : "translate-x-1"
              )}
            />
          </button>
          <span aria-hidden="true" className="text-[15px] text-[#f2f4f3]">
            Bill yearly
          </span>
          <span className="flex h-6 items-center rounded-full bg-[#0c2a20] px-2.5 text-xs leading-none font-medium text-[#7eedc2]">
            Save 20%
          </span>
        </div>

        {/* 3-Tier Cards */}
        <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
          {plans.map((plan) => (
            <PricingTiltCard
              key={plan.name}
              reducedMotion={reducedMotion}
              className={
                plan.featured
                  ? "border-white/10 bg-[#030605] text-white"
                  : "border-white/[0.08] bg-[#111513] text-[#f2f4f3]"
              }
            >
              {plan.featured && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-65">
                  <AuroraCanvas link={auroraLink} reducedMotion={reducedMotion} />
                  <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#030605]/55 to-[#030605]" />
                </div>
              )}

              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-[#52e5ab]/70 to-transparent"
              />

              <div className="relative">
                <div className="flex h-7 items-center justify-between">
                  <h3 className="text-xl font-medium tracking-[-0.02em]">{plan.name}</h3>
                  {plan.featured && (
                    <span className="flex h-7 items-center gap-2 rounded-full bg-white/10 px-3 text-xs leading-none font-medium backdrop-blur-sm">
                      <span className="size-1.5 rounded-full bg-[#52e5ab]" />
                      Most popular
                    </span>
                  )}
                </div>

                <p
                  className={cn(
                    "mt-2 text-[15px] leading-relaxed lg:min-h-12",
                    plan.featured ? "text-white/75" : "text-[#9da3a0]"
                  )}
                >
                  {plan.blurb}
                </p>

                <div className="mt-8 flex flex-wrap items-end gap-2.5">
                  <span className="text-[3.25rem] leading-none font-normal tracking-[-0.04em]">
                    <RollingPrice
                      value={plan.price[billing]}
                      direction={isYearly ? 1 : -1}
                      reducedMotion={reducedMotion}
                    />
                  </span>
                  <span
                    className={cn(
                      "pb-1 text-sm leading-[1.25]",
                      plan.featured ? "text-white/75" : "text-[#9da3a0]"
                    )}
                  >
                    {plan.price.monthly === 0 ? (
                      <>
                        free for as long
                        <br />
                        as you like
                      </>
                    ) : plan.price.monthly === null ? (
                      <>
                        tailored limits
                        <br />
                        &amp; onboarding
                      </>
                    ) : (
                      <>
                        {plan.unit},
                        <br />
                        billed {billing}
                      </>
                    )}
                  </span>
                </div>

                <Link
                  href={plan.href}
                  className={cn(
                    "mt-8 flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-medium transition-transform active:scale-[0.98]",
                    plan.featured
                      ? "bg-white text-[#030605] hover:bg-white/90"
                      : "bg-[#f2f4f3] text-[#030605] hover:bg-white"
                  )}
                >
                  {plan.cta}
                  <ArrowRight className="size-4" />
                </Link>
              </div>

              <ul className="relative flex flex-col gap-3 text-[15px] leading-snug sm:max-lg:pt-1">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex gap-3">
                    <Check className="mt-0.5 size-4 shrink-0 text-[#52e5ab]" strokeWidth={1.75} aria-hidden="true" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </PricingTiltCard>
          ))}
        </div>

        <p className="mt-8 text-center text-sm text-[#9da3a0]">
          Prices are in US dollars.{" "}
          <Link href="/pricing#pricing-comparison" className="text-[#52e5ab] hover:underline">
            Full plan comparison &rarr;
          </Link>
        </p>
      </div>
    </section>
  );
}
