"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { motion } from "framer-motion";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import SpotlightCard from "@/components/SpotlightCard";
import CountUp from "@/components/CountUp";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

/** Avoids theme hydration mismatches while still switching the spotlight palette. */
function useIsDark() {
  const { resolvedTheme } = useTheme();
  const mounted = React.useSyncExternalStore(emptySubscribe, () => true, () => false);
  return mounted ? resolvedTheme === "dark" : true;
}

/* -------------------------------------------------------------------------- */
/* Card                                                                       */
/* -------------------------------------------------------------------------- */

export function BeCard({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("app-panel p-5 sm:p-6", className)} {...props} />;
}

/* -------------------------------------------------------------------------- */
/* Eyebrow pill                                                               */
/* -------------------------------------------------------------------------- */

export function BePill({
  icon: Icon,
  children,
  className,
}: {
  icon: LucideIcon;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-primary",
        className
      )}
    >
      <Icon className="size-3.5" />
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Badge                                                                      */
/* -------------------------------------------------------------------------- */

type BeBadgeTone = "success" | "warning" | "muted";

const BADGE_TONES: Record<BeBadgeTone, string> = {
  success: "bg-primary/10 text-primary ring-primary/20",
  warning: "bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400",
  muted: "bg-muted text-muted-foreground ring-border",
};

export function BeBadge({
  tone = "muted",
  className,
  children,
}: {
  tone?: BeBadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset",
        BADGE_TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Stat card (BeUI-style card + React Bits spotlight & count-up)              */
/* -------------------------------------------------------------------------- */

export function BeStatCard({
  icon: Icon,
  iconClassName,
  label,
  value,
  meta,
  badge,
  badgeTone = "muted",
  actionLabel,
  onClick,
}: {
  icon: LucideIcon;
  iconClassName?: string;
  label: string;
  value: number | string;
  meta?: string;
  badge?: React.ReactNode;
  badgeTone?: BeBadgeTone;
  actionLabel?: string;
  onClick?: () => void;
}) {
  const isDark = useIsDark();

  return (
    <SpotlightCard
      theme={isDark ? "dark" : "light"}
      spotlightColor={isDark ? "rgba(82, 229, 171, 0.18)" : "rgba(16, 185, 129, 0.14)"}
      intensity={0.18}
      borderGlow={0.55}
      spotlightSize={340}
      softness={0.75}
      className={cn(
        "group !rounded-2xl !border !border-border/70 !bg-card/60 !p-5 transition-colors duration-300",
        onClick && "hover:!bg-card"
      )}
    >
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Icon className={cn("mt-0.5 size-6 shrink-0", iconClassName)} strokeWidth={1.7} />
          <div className="min-w-0">
            <p className="text-sm leading-snug text-muted-foreground">{label}</p>
            {typeof value === "number" ? (
              <CountUp
                to={value}
                duration={1.1}
                className="block text-[28px] leading-none font-medium tracking-[-0.02em]"
              />
            ) : (
              <p className="text-[28px] leading-none font-medium tracking-[-0.02em]">{value}</p>
            )}
            {meta && <p className="mt-1.5 text-xs text-muted-foreground">{meta}</p>}
          </div>
        </div>
        {badge && <BeBadge tone={badgeTone}>{badge}</BeBadge>}
      </div>

      {onClick && (
        <>
          <span className="pointer-events-none absolute right-4 bottom-3 z-10 inline-flex items-center gap-0.5 text-[11px] font-medium text-primary opacity-0 transition-opacity duration-300 group-hover:opacity-100">
            {actionLabel ?? "Open"} <ArrowUpRight className="size-3" />
          </span>
          <button
            type="button"
            onClick={onClick}
            aria-label={actionLabel ?? `Open ${label}`}
            className="absolute inset-0 z-20 cursor-pointer rounded-2xl focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:outline-none"
          />
        </>
      )}
    </SpotlightCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Tabs                                                                       */
/* -------------------------------------------------------------------------- */

export type BeTabItem = {
  value: string;
  label: string;
  description: string;
  icon: LucideIcon;
};

export function BeTabs({
  tabs,
  value,
  onValueChange,
  className,
}: {
  tabs: readonly BeTabItem[];
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-x-auto rounded-2xl border border-border/70 bg-card/40 p-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
    >
      <div role="tablist" aria-label="Settings sections" className="flex min-w-max items-stretch gap-1">
        {tabs.map((tab) => {
          const active = tab.value === value;
          const Icon = tab.icon;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onValueChange(tab.value)}
              className={cn(
                "relative flex min-w-[126px] flex-col items-start gap-0.5 rounded-xl px-3.5 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:outline-none",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {active && (
                <motion.span
                  layoutId="settings-active-tab"
                  className="absolute inset-0 rounded-xl bg-primary/10 ring-1 ring-primary/20 ring-inset"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative flex items-center gap-2 text-sm font-medium">
                <Icon className="size-4" />
                {tab.label}
              </span>
              <span className="relative pl-6 text-[11px] leading-snug text-muted-foreground/80">
                {tab.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Section header                                                             */
/* -------------------------------------------------------------------------- */

export function BeSectionHeader({
  icon: Icon,
  title,
  description,
  actions,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Icon className="size-5" />
        </span>
        <div>
          <h2 className="text-lg font-medium tracking-[-0.02em]">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Action row                                                                 */
/* -------------------------------------------------------------------------- */

export function BeActionRow({
  icon: Icon,
  iconClassName,
  title,
  description,
  children,
  className,
}: {
  icon: LucideIcon;
  iconClassName?: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/40 p-4",
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg bg-muted", iconClassName)}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-medium">{title}</p>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
