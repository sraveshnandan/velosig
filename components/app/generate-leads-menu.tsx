"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Globe, LockKeyhole, MonitorSmartphone, Radar, Sparkles } from "lucide-react";
import { useLeadRun, type RunMode } from "@/components/app/lead-run-provider";
import { UpgradeDialog } from "@/components/app/upgrade-dialog";
import { SearchScopeSelector } from "@/components/app/search-scope-selector";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { parseSearchScope, type SearchScope } from "@/lib/search-scope";
import { cn } from "@/lib/utils";
import type { ProFeatureKey } from "@/lib/pro-features";

const SCOPE_STORAGE_KEY = "velosig_search_scope";

export function LeadsPageGenerate() {
  const { active, starting, startError, startRun } = useLeadRun();
  const busy = active || starting;
  return (
    <div className="space-y-2">
      <GenerateLeadsMenu onStart={startRun} disabled={busy}>
        {busy ? <Spinner /> : <Sparkles />}
        {starting ? "Starting agent…" : active ? "Agent running…" : "Generate leads"}
      </GenerateLeadsMenu>
      {startError && <p role="alert" className="text-sm text-destructive">{startError}</p>}
    </div>
  );
}

/** "Generate leads" button with Target Audience (All / Individuals / Companies / Enterprise) + Quick / Deep choice. */
export function GenerateLeadsMenu({
  onStart,
  disabled,
  size,
  className,
  children,
}: {
  onStart: (mode: RunMode, scope: SearchScope) => void;
  disabled: boolean;
  size?: "lg";
  className?: string;
  children: React.ReactNode;
}) {
  const { usage, resetCountdown, plan } = useLeadRun();
  const [scope, setScope] = useState<SearchScope>(() => {
    if (typeof window === "undefined") return "all";
    return parseSearchScope(window.localStorage.getItem(SCOPE_STORAGE_KEY));
  });
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeFeature, setUpgradeFeature] = useState<ProFeatureKey>("deepSearch");
  const deepLocked = plan === "free";

  function handleScopeChange(next: SearchScope) {
    setScope(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SCOPE_STORAGE_KEY, next);
    }
  }

  if (usage?.runsRemaining === 0) {
    const reset = resetCountdown ? `Resets in ${resetCountdown}` : "Resets at midnight UTC";
    return (
      <div className={cn("flex flex-col items-start gap-1.5", className)}>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger render={<span tabIndex={0} aria-label={reset} />}>
              <Button size={size} disabled className="pointer-events-none gap-2">{children}</Button>
            </TooltipTrigger>
            <TooltipContent>{reset}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <p className="text-xs text-muted-foreground">
          {reset}
          {usage.plan === "free" && <> · <Link href="/billing" className="text-primary underline underline-offset-2">Upgrade</Link></>}
        </p>
      </div>
    );
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size={size} disabled={disabled} className={cn("gap-2", className)} />}>
          {children}
          <ChevronDown className="size-4 opacity-70" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-96 p-2">
          <div className="px-1.5 pt-1 pb-2">
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              1. Search area
            </p>
            <SearchScopeSelector value={scope} onChange={handleScopeChange} compact />
          </div>
          <DropdownMenuSeparator />
          <p className="px-1.5 pt-1.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            2. Search depth
          </p>
          <DropdownMenuItem onClick={() => onStart("quick", scope)} className="items-start gap-3 p-2.5">
            <Globe className="mt-0.5 size-4 text-muted-foreground" />
            <span className="min-w-0">
              <span className="block font-medium">Quick search</span>
              <span className="block text-xs text-muted-foreground">Public web (Reddit, Hacker News, Bluesky, web)</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              if (deepLocked) {
                setUpgradeFeature("deepSearch");
                setUpgradeOpen(true);
              } else {
                onStart("deep", scope);
              }
            }}
            aria-haspopup={deepLocked ? "dialog" : undefined}
            className="items-start gap-3 p-2.5"
          >
            <MonitorSmartphone className="mt-0.5 size-4 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 font-medium">
                Deep search
                {deepLocked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary ring-1 ring-primary/20 ring-inset">
                    <LockKeyhole className="size-2.5" />
                    Pro
                  </span>
                )}
              </span>
              <span className="block text-xs text-muted-foreground">
                {deepLocked
                  ? "Cloud Computer search · upgrade to unlock"
                  : "Web + cloud computer · uses your connected accounts (~5 min)"}
              </span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              if (deepLocked) {
                setUpgradeFeature("agentReachSearch");
                setUpgradeOpen(true);
              } else {
                onStart("reach", scope);
              }
            }}
            aria-haspopup={deepLocked ? "dialog" : undefined}
            className="items-start gap-3 p-2.5"
          >
            <Radar className="mt-0.5 size-4 text-emerald-400" />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 font-medium">
                Agent-Reach search
                {deepLocked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary ring-1 ring-primary/20 ring-inset">
                    <LockKeyhole className="size-2.5" />
                    Pro
                  </span>
                )}
              </span>
              <span className="block text-xs text-muted-foreground">
                {deepLocked
                  ? "Broader public-source discovery · upgrade to unlock"
                  : "Native sources + isolated Agent-Reach public search"}
              </span>
            </span>
          </DropdownMenuItem>
          {deepLocked && (
            <p className="px-2.5 pt-1.5 pb-1 text-[11px] text-muted-foreground">
              Deep search is a Pro feature.
            </p>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <UpgradeDialog feature={upgradeFeature} open={upgradeOpen} onOpenChange={setUpgradeOpen} />
    </>
  );
}
