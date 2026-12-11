"use client";

import Link from "next/link";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { PRO_FEATURES, type ProFeatureKey } from "@/lib/pro-features";
import { cn } from "@/lib/utils";

/**
 * One reusable upgrade modal for every Pro-gated surface.
 * Design language: dark glass panel, primary (#52E5AB) signal, spotlight glow and
 * a compact free → pro comparison so the upgrade is concrete rather than vague.
 */
export function UpgradeDialog({
  feature,
  open,
  onOpenChange,
  className,
}: {
  feature: ProFeatureKey | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
}) {
  const meta = feature ? PRO_FEATURES[feature] : null;
  const Icon = meta?.icon;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton
        className={cn(
          "overflow-hidden border-border/80 bg-card p-0 text-sm sm:max-w-[460px]",
          className
        )}
      >
        {meta && Icon ? (
          <div className="relative">
            {/* Ambient signal glow + grid, clipped by the dialog radius. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-52 bg-[radial-gradient(120%_100%_at_50%_0%,color-mix(in_oklab,var(--primary)_24%,transparent),transparent_72%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-grid opacity-[0.22] [mask-image:linear-gradient(to_bottom,black,transparent_58%)]"
            />

            <div className="relative px-6 pt-6 pb-5 sm:px-7 sm:pt-7">
              <div className="flex items-center justify-between gap-3">
                <span className="app-eyebrow">
                  <Sparkles className="size-3" /> Pro feature
                </span>
                <span className="pr-7 font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                  Free → Pro
                </span>
              </div>

              <div className="mt-6 flex items-start gap-4">
                <span className="relative grid size-14 shrink-0 place-items-center rounded-2xl border border-primary/25 bg-primary/10 text-primary glow-primary">
                  <Icon className="size-6" strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <p className="mb-1 text-[11px] font-medium tracking-[0.12em] text-primary uppercase">
                    {meta.label}
                  </p>
                  <DialogTitle className="text-[22px] leading-[1.15] font-medium tracking-[-0.035em]">
                    {meta.headline}
                  </DialogTitle>
                  <DialogDescription className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                    {meta.description}
                  </DialogDescription>
                </div>
              </div>
            </div>

            <div className="relative border-t border-border/60 bg-background/45 px-6 py-5 sm:px-7">
              <ul className="space-y-2.5">
                {meta.perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-2.5 text-[13px]">
                    <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                      <Check className="size-2.5" strokeWidth={3} />
                    </span>
                    <span className="text-foreground/90">{perk}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-border/60 bg-card/50 p-3">
                  <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                    Free
                  </span>
                  <p className="mt-1 leading-snug text-muted-foreground">{meta.freeLimit}</p>
                </div>
                <div className="rounded-xl border border-primary/25 bg-primary/10 p-3">
                  <span className="flex items-center gap-1 font-mono text-[10px] tracking-[0.14em] text-primary uppercase">
                    <Sparkles className="size-3" /> Pro
                  </span>
                  <p className="mt-1 leading-snug text-foreground">{meta.proLimit}</p>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2">
                <Button
                  nativeButton={false}
                  render={<Link href="/billing" onClick={() => onOpenChange(false)} />}
                  className="w-full gap-1.5"
                  size="lg"
                >
                  Upgrade to Pro <ArrowRight className="size-4" />
                </Button>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="rounded-lg py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:outline-none"
                >
                  Maybe later
                </button>
              </div>

              <p className="mt-2 text-center text-[11px] text-muted-foreground/80">
                Includes 10 searches a day, up to 100 leads per search and every Pro tool.
              </p>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
