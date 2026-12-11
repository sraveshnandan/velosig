"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Crown, Shield, Cpu } from "lucide-react";
import { cn } from "@/lib/utils";
import { BeBadge } from "@/components/app/settings/beui";

interface UsageTabProps {
  usage: {
    plan: "free" | "pro";
    runsUsed: number;
    runsLimit: number;
    runsRemaining: number;
    resetsAt: string;
    leadsPerRunLimit: number | null;
  } | null;
  effectivePlan: "free" | "pro" | "trial";
  trialDaysLeft: number;
  featureLimits: Record<string, number | boolean | "unlimited">;
}

const PLAN_LABELS: Record<string, string> = {
  dailySearches: "Daily searches",
  leadsPerSearch: "Leads per search",
  deepSearch: "Deep search (Cloud Computer)",
  competitorTracking: "Competitor tracking",
  scheduledRuns: "Active scheduled runs",
  pipelineSync: "Pipeline sync",
  alerts: "Slack / Discord / Telegram alerts",
  maxBusinesses: "Max businesses",
};

export function UsageTab({ usage, effectivePlan, trialDaysLeft, featureLimits }: UsageTabProps) {
  if (!usage) {
    return <p className="text-sm text-muted-foreground">Usage data is unavailable right now.</p>;
  }

  const percent = usage.runsLimit > 0 ? Math.min(100, Math.round((usage.runsUsed / usage.runsLimit) * 100)) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Current plan</span>
          {effectivePlan === "pro" ? (
            <BeBadge tone="success">
              <Crown className="size-3" /> Pro
            </BeBadge>
          ) : effectivePlan === "trial" ? (
            <BeBadge tone="warning">
              <Cpu className="size-3" /> Pro trial · {trialDaysLeft}d left
            </BeBadge>
          ) : (
            <BeBadge tone="muted">
              <Shield className="size-3" /> Free
            </BeBadge>
          )}
        </div>
        <Button
          variant={effectivePlan === "free" ? "default" : "outline"}
          size="sm"
          nativeButton={false}
          render={<Link href="/billing" />}
        >
          {effectivePlan === "free" ? "Upgrade to Pro" : "Manage plan"}
        </Button>
      </div>

      <div className="rounded-xl border border-border/60 bg-background/40 p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="font-medium">Searches today</span>
          <span className="font-mono text-lg tabular-nums">
            {usage.runsUsed} / {usage.runsLimit}
          </span>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {usage.resetsAt ? `Resets ${new Date(usage.resetsAt).toLocaleString()}` : "Resets at midnight UTC"} ·{" "}
          {usage.runsRemaining} remaining
        </p>
      </div>

      <div>
        <h3 className="mb-3 text-xs font-medium tracking-wider text-muted-foreground uppercase">Feature limits</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(featureLimits).map(([key, value]) => {
            const enabled = value === true || (typeof value === "number" && value > 0) || value === "unlimited";
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/40 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={cn("size-2 shrink-0 rounded-full", enabled ? "bg-primary" : "bg-muted-foreground/30")} />
                  <span className="truncate text-sm">{PLAN_LABELS[key] || key}</span>
                </div>
                <span className={cn("shrink-0 text-sm font-medium", enabled ? "text-primary" : "text-muted-foreground")}>
                  {value === true ? "Enabled" : value === false ? "Disabled" : value === "unlimited" ? "Unlimited" : String(value)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
