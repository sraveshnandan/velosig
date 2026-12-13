"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, Minus } from "lucide-react";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { PricingSection } from "@/components/app/pricing-section";
import { ProGiftWidget } from "@/components/app/pro-gift-widget";

const COMPARISON_ROWS = [
  { feature: "Daily Searches", free: "2 / day", pro: "10 / day" },
  { feature: "Leads Per Search", free: "5 leads", pro: "Up to 100 leads" },
  { feature: "Target Modes (Individuals / Companies / Enterprise)", free: "Included", pro: "Included" },
  { feature: "Quick Web & Social Search", free: "Included", pro: "Included" },
  { feature: "Cloud Computer Deep Search", free: "—", pro: "40 turns/run + Co-Pilot" },
  { feature: "Competitor Post Engager Monitoring", free: "—", pro: "Business-Scoped Monitoring" },
  { feature: "B2B De-Anonymization & MX Verification", free: "Included", pro: "Priority Enrichment" },
  { feature: "Anti-Shadowban 90/10 Drafts & X DM Queue", free: "Included", pro: "Included" },
  { feature: "BYOK AI Models (OpenAI, Gemini, Cerebras, Groq, OpenRouter)", free: "Included", pro: "Included" },
  { feature: "Automated Pipelines & Step 2 Drip", free: "—", pro: "Unlimited + Step 2 Drip" },
  { feature: "Scheduled Recurring Scans", free: "—", pro: "Up to 5 active schedules" },
  { feature: "Slack, Discord & Telegram Alerts", free: "—", pro: "Included" },
  { feature: "CSV / JSON & CRM Sync", free: "CSV / JSON", pro: "CSV / JSON + Smartlead + Instantly + HubSpot" },
];

const subscribeReducedMotion = (cb: () => void) => {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const getReducedMotionSnapshot = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const getReducedMotionServerSnapshot = () => false;

function Value({ value }: { value: string }) {
  if (value === "—") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[#6d7571]">
        <Minus className="size-3.5" aria-hidden="true" />
        <span className="sr-only">Not included</span>
      </span>
    );
  }
  return <span>{value}</span>;
}

export function PricingView({
  signedIn = false,
  isPro = false,
  hasRequestedPro = false,
}: {
  signedIn?: boolean;
  isPro?: boolean;
  hasRequestedPro?: boolean;
}) {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  return (
    <div className="dark min-h-screen overflow-x-clip bg-[#030605] text-[#f2f4f3]">
      <SaasNavbar signedIn={signedIn} />

      <main className="relative overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(ellipse_55%_45%_at_50%_0%,rgba(82,229,171,0.14),transparent_72%)]"
        />

        <section className="relative mx-auto max-w-[1160px] px-4 pt-16 sm:px-6 sm:pt-24">
          <span className="app-eyebrow">Pricing</span>
          <h1 className="mt-5 max-w-[18ch] text-4xl font-medium leading-[1.02] tracking-[-0.045em] sm:text-6xl">
            Simple, transparent pricing.
          </h1>
          <p className="mt-4 max-w-[560px] text-[17px] leading-relaxed text-[#9da3a0]">
            Start finding high-intent buyers for free. Upgrade when you want Cloud Computer deep
            search, competitor engagers, and automated drip pipelines.
          </p>
        </section>

        <div className="relative mt-16">
          <PricingSection
            signedIn={signedIn}
            isPro={isPro}
            reducedMotion={reducedMotion}
            showHeading={false}
          />
        </div>

        <section id="pricing-comparison" className="relative mx-auto max-w-[1160px] scroll-mt-24 px-4 pb-24 sm:px-6 sm:pb-32">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-end lg:gap-x-16">
            <h2 className="max-w-[16ch] text-3xl font-medium leading-[1.08] tracking-[-0.03em] sm:text-4xl">
              Every capability, side by side
            </h2>
            <p className="max-w-[440px] text-[17px] leading-relaxed text-[#9da3a0] lg:pb-1.5">
              No hidden add-ons. The Pro plan unlocks the full autonomous pipeline, while Free stays
              genuinely useful for solo founders.
            </p>
          </div>

          <div className="mt-8 overflow-hidden rounded-[26px] border border-white/[0.1] bg-[#0b100e] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]">
            <div className="overflow-x-auto" role="region" aria-label="Compare plans" tabIndex={0}>
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-white/[0.03]">
                    <th scope="col" className="px-5 py-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9da3a0]">
                      Capability
                    </th>
                    <th scope="col" className="px-5 py-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9da3a0]">
                      Free
                    </th>
                    <th scope="col" className="px-5 py-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#52e5ab]">
                      Pro
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07]">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature} className="transition-colors hover:bg-white/[0.02]">
                      <th scope="row" className="px-5 py-3.5 font-medium text-[#f2f4f3]">
                        {row.feature}
                      </th>
                      <td className="px-5 py-3.5 text-[#9da3a0]">
                        <Value value={row.free} />
                      </td>
                      <td className="px-5 py-3.5 font-medium text-[#f2f4f3]">
                        <Value value={row.pro} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-white/[0.09] bg-white/[0.02] px-6 py-5">
            <div>
              <p className="text-sm font-medium text-[#f2f4f3]">Not sure which plan fits?</p>
              <p className="mt-1 text-sm text-[#9da3a0]">
                Start free — no card required. You can request Pro access from inside your workspace.
              </p>
            </div>
            <Link
              href={signedIn ? "/dashboard" : "/sign-up"}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#52e5ab] px-6 text-sm font-semibold text-[#0a0b0b] transition-colors hover:bg-[#6ff0c2]"
            >
              <Check className="size-4" aria-hidden="true" />
              {signedIn ? "Open dashboard" : "Start free"}
            </Link>
          </div>
        </section>
      </main>

      <SaasFooter />
      <ProGiftWidget signedIn={signedIn} isPro={isPro} hasRequestedPro={hasRequestedPro} />
    </div>
  );
}
