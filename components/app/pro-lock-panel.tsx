"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, LockKeyhole } from "lucide-react";
import { UpgradeDialog } from "@/components/app/upgrade-dialog";
import { Button } from "@/components/ui/button";
import { PRO_FEATURES, type ProFeatureKey } from "@/lib/pro-features";
import { cn } from "@/lib/utils";

/**
 * In-page locked state for Pro-only routes and sections.
 * The sidebar intercepts clicks for free users, but direct URLs and deep links
 * still need a real gate that opens the same upgrade modal.
 */
export function ProLockPanel({
  feature,
  variant = "panel",
  className,
}: {
  feature: ProFeatureKey;
  variant?: "panel" | "inline";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const meta = PRO_FEATURES[feature];
  const Icon = meta.icon;
  const panel = variant === "panel";

  return (
    <>
      <div
        className={cn(
          "relative overflow-hidden",
          panel ? "app-panel p-6 sm:p-8" : "p-5 sm:p-6",
          className
        )}
      >
        {panel && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_90%_at_12%_0%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent_68%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-grid opacity-20 [mask-image:linear-gradient(135deg,black,transparent_58%)]"
            />
          </>
        )}

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
              <Icon className="size-5" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <span className="app-eyebrow">
                <LockKeyhole className="size-3" /> Pro feature
              </span>
              <h2 className="mt-2.5 text-xl font-medium tracking-[-0.035em] sm:text-2xl">
                {meta.headline}
              </h2>
              <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-muted-foreground">
                {meta.description}
              </p>
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
                {meta.perks.map((perk) => (
                  <li key={perk} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Check className="size-3.5 shrink-0 text-primary" strokeWidth={2.5} />
                    {perk}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:min-w-44">
            <Button
              type="button"
              size="lg"
              className="gap-1.5"
              onClick={() => setOpen(true)}
            >
              Upgrade to Pro <ArrowRight className="size-4" />
            </Button>
            <Button
              nativeButton={false}
              render={<Link href="/billing" />}
              variant="outline"
              size="lg"
            >
              Compare plans
            </Button>
          </div>
        </div>
      </div>

      <UpgradeDialog feature={feature} open={open} onOpenChange={setOpen} />
    </>
  );
}
