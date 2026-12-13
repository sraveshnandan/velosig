"use client";

import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useState } from "react";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  GitBranch,
  Layers,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Moon,
  Plug,
  Radar,
  Shield,
  Sparkles,
  Sun,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLeadRun } from "@/components/app/lead-run-provider";
import { Logo } from "@/components/app/brand";
import { signOutAction } from "@/app/actions/auth";
import { BusinessSwitcher, type SwitcherBusiness } from "@/components/app/business-switcher";
import { UpgradeDialog } from "@/components/app/upgrade-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { isFeatureEnabled } from "@/lib/feature-flags";
import type { FeatureKey } from "@/lib/feature-flags";
import type { ProFeatureKey } from "@/lib/pro-features";
import type { LucideIcon } from "lucide-react";
import { useTheme } from "next-themes";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  feature: string;
  /** When set, Free-plan users get the upgrade modal instead of the page. */
  proFeature?: ProFeatureKey;
}

const nav: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, feature: "dashboard" },
  { href: "/assistant", label: "Assistant", icon: Sparkles, feature: "assistant" },
  { href: "/leads", label: "Leads", icon: Users, feature: "leads" },
  { href: "/pipelines", label: "Pipelines", icon: GitBranch, feature: "pipelineSync", proFeature: "pipelineSync" },
  { href: "/marketplace", label: "Marketplace", icon: Layers, feature: "marketplace" },
  { href: "/alerts", label: "Alerts", icon: Bell, feature: "alerts", proFeature: "alerts" },
  { href: "/schedules", label: "Schedules", icon: CalendarClock, feature: "scheduledRuns", proFeature: "scheduledRuns" },
  { href: "/billing", label: "Plans", icon: CreditCard, feature: "billing" },
  { href: "/connect", label: "Connect socials", icon: Plug, feature: "connectSocials" },
];

const adminNav: NavItem[] = [
  { href: "/admin", label: "Admin", icon: Shield, feature: "admin" },
];

function ProPill() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary ring-1 ring-primary/20 ring-inset">
      <LockKeyhole className="size-2.5" />
      Pro
    </span>
  );
}

export function AppSidebar({
  user,
  businesses,
  activeBusinessId,
  isAdmin,
  effectivePlan,
  trialDaysLeft,
}: {
  user: { name: string | null; email: string; image: string | null };
  businesses: SwitcherBusiness[];
  activeBusinessId: string | null;
  isAdmin?: boolean;
  effectivePlan: "free" | "pro" | "trial";
  trialDaysLeft: number;
}) {
  const pathname = usePathname();
  const { usage, resetCountdown } = useLeadRun();
  const { resolvedTheme, setTheme } = useTheme();

  const emptySubscribe = () => () => {};
  const mounted = React.useSyncExternalStore(emptySubscribe, () => true, () => false);

  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        return localStorage.getItem("scout_sidebar_collapsed") === "true";
      } catch {
        return false;
      }
    }
    return false;
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  React.useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia("(min-width: 48rem)");
    const close = () => setMobileOpen(false);
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [mobileOpen]);
  const [upgradeFeature, setUpgradeFeature] = useState<ProFeatureKey | null>(null);

  const isLocked = (item: NavItem) =>
    Boolean(item.proFeature && !isFeatureEnabled(item.proFeature, effectivePlan));

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("scout_sidebar_collapsed", String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const activeBusiness = businesses.find((b) => b.id === activeBusinessId);



  return (
    <>
      {/* Mobile Top Header (Screens < 768px) */}
      <header className="sticky top-0 z-40 flex h-15 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border bg-sidebar/90 px-4 py-3 text-sidebar-foreground backdrop-blur-xl md:hidden">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2">
          <div className="relative grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Radar className="size-4" />
          </div>
          <span className="text-base font-semibold tracking-tight">Velosig</span>
          {activeBusiness && (
            <span className="ml-1 max-w-[120px] truncate rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">
              {activeBusiness.name}
            </span>
          )}
        </Link>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger
            aria-label="Open navigation"
            className="grid size-10 shrink-0 place-items-center rounded-md border text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <Menu className="size-5" />
          </SheetTrigger>
          <SheetContent side="top" className="max-h-dvh gap-0 overflow-y-auto overscroll-contain bg-background p-4">
            <SheetTitle className="mb-4">Navigation</SheetTitle>
            <div className="mb-4">
              <BusinessSwitcher businesses={businesses} activeId={activeBusinessId} plan={effectivePlan} />
            </div>
            <nav className="flex flex-col gap-1">
              {nav.map((item) => {
                const { href, label, icon: Icon, proFeature } = item;
                const locked = isLocked(item);
                const active = pathname === href;
                const className = cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
                  active && "bg-primary/10 font-medium text-foreground ring-1 ring-inset ring-primary/15"
                );
                const content = (
                  <>
                    <Icon className={cn("size-4 shrink-0", active && "text-primary")} />
                    <span className="flex-1 truncate">{label}</span>
                    {locked && <ProPill />}
                  </>
                );

                return locked && proFeature ? (
                  <button
                    key={href}
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => {
                      setUpgradeFeature(proFeature);
                      setMobileOpen(false);
                    }}
                    className={className}
                  >
                    {content}
                  </button>
                ) : (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={className}
                  >
                    {content}
                  </Link>
                );
              })}
              {isAdmin && adminNav
                .filter((item) => item.feature === "admin" || isFeatureEnabled(item.feature as FeatureKey, effectivePlan))
                .map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={pathname === href ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
                      pathname === href && "bg-primary/10 font-medium text-foreground ring-1 ring-inset ring-primary/15"
                    )}
                  >
                    <Icon className={cn("size-4", pathname === href && "text-primary")} />
                    {label}
                  </Link>
                ))}
            </nav>

            <div className="mt-4 border-t pt-4">
              {usage && (
                <Link
                  href="/billing"
                  onClick={() => setMobileOpen(false)}
                  className="mb-3 block rounded-md border px-2.5 py-2 text-xs hover:bg-sidebar-accent"
                >
                  <span className="font-medium">
                    {effectivePlan === "pro" ? "Pro" : effectivePlan === "trial" ? `Pro (trial: ${trialDaysLeft}d left)` : "Free"} · {usage.runsRemaining} of {usage.runsLimit} searches left today
                  </span>
                  <progress
                    aria-label="Daily searches used"
                    max={usage.runsLimit}
                    value={Math.min(usage.runsUsed, usage.runsLimit)}
                    className="my-1.5 block h-1 w-full overflow-hidden rounded-full bg-secondary [&::-webkit-progress-bar]:bg-secondary [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
                  />
                  <span className="text-muted-foreground">
                    {resetCountdown ? `Resets in ${resetCountdown}` : "Resets at midnight UTC"}
                  </span>
                </Link>
              )}

              {/* Profile Card */}
              <Link
                href="/settings"
                onClick={() => setMobileOpen(false)}
                className="mb-3 flex items-center gap-3 rounded-lg border bg-card p-3 hover:bg-sidebar-accent/50 transition-colors"
              >
                <Avatar className="size-9">
                  <AvatarImage src={user.image ?? undefined} alt="" />
                  <AvatarFallback className="text-sm font-medium">
                    {user.name?.charAt(0).toUpperCase() ?? user.email.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{user.name ?? "User"}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </div>
              </Link>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                className="mb-3 flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
              >
                {!mounted ? (
                  <Moon className="size-5" />
                ) : resolvedTheme === "dark" ? (
                  <Sun className="size-5 text-primary transition-transform duration-200 hover:rotate-12" />
                ) : (
                  <Moon className="size-5 text-foreground transition-transform duration-200 hover:-rotate-12" />
                )}
                <span>Toggle theme</span>
              </button>


              <form action={signOutAction}>
                <button
                  type="submit"
                  onClick={() => setMobileOpen(false)}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
                >
                  <LogOut className="size-4" /> Sign out
                </button>
              </form>
            </div>
          </SheetContent>
        </Sheet>
      </header>

      {/* Desktop Sticky Collapsible Sidebar (Screens >= 768px) */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto overscroll-contain [scrollbar-width:thin] [&>*]:shrink-0 border-r border-sidebar-border bg-sidebar p-3 text-sidebar-foreground transition-all duration-200 ease-in-out md:flex",
          collapsed ? "w-16 items-center px-1" : "w-56"
        )}
      >
        {/* Top Header with Logo and Collapse Toggle */}
        <div className={cn("flex items-center pb-4", collapsed ? "flex-col gap-3 justify-center" : "justify-between px-1")}>
          {collapsed ? (
            <Link href="/dashboard" title="Velosig Dashboard" className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground glow-primary">
              <Radar className="size-4.5" />
            </Link>
          ) : (
            <Logo className="px-1" />
          )}

          <button
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
          >
            {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
          </button>
        </div>

        {/* Business Switcher */}
        <div className="w-full pb-3">
          <BusinessSwitcher businesses={businesses} activeId={activeBusinessId} compact={collapsed} plan={effectivePlan} />
        </div>

        {/* Navigation Items */}
        <nav className="flex w-full flex-col gap-1">
          {nav.map((item) => {
            const { href, label, icon: Icon, proFeature } = item;
            const locked = isLocked(item);
            const active = pathname === href;
            const className = cn(
              "relative flex items-center rounded-xl text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground",
              collapsed ? "size-10 justify-center" : "gap-3 px-3 py-2",
              active && "bg-primary/10 font-medium text-foreground ring-1 ring-inset ring-primary/15"
            );
            const content = (
              <>
                <span className="relative flex shrink-0 items-center justify-center">
                  <Icon className={cn("size-4 shrink-0", active && "text-primary")} />
                  {locked && collapsed && (
                    <LockKeyhole className="absolute -right-1.5 -bottom-1.5 size-2.5 rounded-full bg-sidebar text-primary" />
                  )}
                </span>
                {!collapsed && <span className="flex-1 truncate">{label}</span>}
                {locked && !collapsed && <ProPill />}
              </>
            );

            return locked && proFeature ? (
              <button
                key={href}
                type="button"
                aria-haspopup="dialog"
                title={collapsed ? `${label} — Pro feature` : undefined}
                onClick={() => setUpgradeFeature(proFeature)}
                className={className}
              >
                {content}
              </button>
            ) : (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                aria-current={active ? "page" : undefined}
                className={className}
              >
                {content}
              </Link>
            );
          })}
          {isAdmin && adminNav.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center rounded-xl text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground",
                  collapsed ? "size-10 justify-center" : "gap-3 px-3 py-2",
                  active && "bg-primary/10 font-medium text-foreground ring-1 ring-inset ring-primary/15"
                )}
              >
                <Icon className={cn("size-4 shrink-0", active && "text-primary")} />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Section: Plan & Sign Out */}
        <div className="mt-auto w-full space-y-2 pt-3">
          {usage && (
            <Link
              href="/billing"
              title={collapsed ? `${effectivePlan === "pro" ? "Pro" : effectivePlan === "trial" ? `Pro (trial: ${trialDaysLeft}d left)` : "Free"} (${usage.runsRemaining}/${usage.runsLimit} searches left)` : undefined}
              className={cn(
                "block rounded-md border text-xs hover:bg-sidebar-accent",
                collapsed ? "p-2 text-center" : "p-2.5"
              )}
            >
              {collapsed ? (
                <div className="text-[10px] font-semibold text-primary">
                  {usage.runsRemaining}
                </div>
              ) : (
                <>
                  <span className="block font-medium">
                    {effectivePlan === "pro" ? "Pro" : effectivePlan === "trial" ? `Pro (trial: ${trialDaysLeft}d left)` : "Free"} · {usage.runsRemaining} of {usage.runsLimit} left
                  </span>
                  <progress
                    aria-label="Daily searches used"
                    max={usage.runsLimit}
                    value={Math.min(usage.runsUsed, usage.runsLimit)}
                    className="my-1.5 block h-1 w-full overflow-hidden rounded-full bg-secondary [&::-webkit-progress-bar]:bg-secondary [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
                  />
                  <span className="block text-[11px] text-muted-foreground">
                    {resetCountdown ? `Resets in ${resetCountdown}` : "Midnight UTC"}
                  </span>
                </>
              )}
            </Link>
          )}

          {!collapsed ? (
            <>
              {/* Profile Card */}
              <Link href="/settings" className="flex items-center gap-3 rounded-lg border bg-card p-3 hover:bg-sidebar-accent/50 transition-colors">
                <Avatar className="size-9">
                  <AvatarImage src={user.image ?? undefined} alt="" />
                  <AvatarFallback className="text-sm font-medium">
                    {user.name?.charAt(0).toUpperCase() ?? user.email.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{user.name ?? "User"}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </div>
                
              </Link>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                className="flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
              >
                {!mounted ? (
                  <Moon className="size-5" />
                ) : resolvedTheme === "dark" ? (
                  <Sun className="size-5 text-primary transition-transform duration-200 hover:rotate-12" />
                ) : (
                  <Moon className="size-5 text-foreground transition-transform duration-200 hover:-rotate-12" />
                )}
                <span>Toggle theme</span>
              </button>
            </>
          ) : (
            <Link
              href="/settings"
              title="Profile settings"
              className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
            >
              <Avatar className="size-8">
                <AvatarImage src={user.image ?? undefined} alt="" />
                <AvatarFallback className="text-xs font-medium">
                  {user.name?.charAt(0).toUpperCase() ?? user.email.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </Link>
          )}

          <form action={signOutAction} className="w-full">
            <button
              type="submit"
              title={collapsed ? "Sign out" : undefined}
              className={cn(
                "flex w-full items-center rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground",
                collapsed ? "size-10 justify-center hover:bg-sidebar-accent" : "gap-3 px-3 py-2"
              )}
            >
              <LogOut className="size-4 shrink-0" />
              {!collapsed && <span>Sign out</span>}
            </button>
          </form>
        </div>
      </aside>

      <UpgradeDialog
        feature={upgradeFeature}
        open={upgradeFeature !== null}
        onOpenChange={(open) => {
          if (!open) setUpgradeFeature(null);
        }}
      />
    </>
  );
}