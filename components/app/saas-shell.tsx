"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Bell, GitBranch, Layers, Menu, Monitor, Radar, ShieldCheck, Sparkles, X } from "lucide-react";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { cn } from "@/lib/utils";

const PRODUCT_LINKS = [
  { href: "/#simulation", label: "Live intent radar", desc: "Monitor Reddit, X, HN and GitHub", icon: Radar },
  { href: "/#pipelines", label: "Automated pipelines", desc: "Reviewed or autopilot follow-ups", icon: GitBranch },
  { href: "/#copilot", label: "Cloud Computer", desc: "Deep search inside walled gardens", icon: Monitor },
  { href: "/#channels", label: "Integrations", desc: "Alerts, inboxes and CRM exports", icon: Layers },
];

const RESOURCE_LINKS = [
  { href: "/docs", label: "Documentation", desc: "Setup, webhooks and the 90/10 playbook", icon: Sparkles },
  { href: "/changelog", label: "Changelog", desc: "Product releases and engine upgrades", icon: Bell },
  { href: "/#security", label: "Security", desc: "Public data and approval safeguards", icon: ShieldCheck },
];

function MenuLinks({ items }: { items: typeof PRODUCT_LINKS }) {
  return (
    <div className="w-72 space-y-1 p-1.5">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavigationMenuLink key={item.href} href={item.href} className="items-start gap-3 rounded-xl p-3 hover:bg-secondary/70">
            <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-3.5" strokeWidth={1.6} />
            </span>
            <span>
              <span className="block text-xs font-medium text-foreground">{item.label}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{item.desc}</span>
            </span>
          </NavigationMenuLink>
        );
      })}
    </div>
  );
}

export function SaasNavbar({ signedIn = false }: { signedIn?: boolean }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
const mobileOpenRef = useRef<boolean>(false);

  useEffect(() => {
    mobileOpenRef.current = false;
  }, [pathname]);

  useEffect(() => {
    setMobileOpen(mobileOpenRef.current);
  }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMobileOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  const linkClass = (href: string) =>
    cn(
      "rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-200 hover:bg-secondary/70 hover:text-foreground",
      pathname === href && "bg-secondary text-foreground"
    );

  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/85 backdrop-blur-2xl">
      <div className="mx-auto grid h-16 max-w-[1280px] grid-cols-[1fr_auto] items-center px-4 sm:px-6 lg:grid-cols-[1fr_auto_1fr]">
        <Link href="/" className="group flex w-fit items-center gap-2.5" aria-label="Velosig home">
          <span className="grid size-8 place-items-center rounded-xl border border-primary/25 bg-primary text-primary-foreground transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:rotate-6">
            <Radar className="size-4" strokeWidth={1.7} />
          </span>
          <span className="text-sm font-semibold tracking-[-0.02em]">Velosig</span>
        </Link>

        <NavigationMenu className="hidden rounded-full border border-border/70 bg-card/60 p-1 lg:flex">
          <NavigationMenuList className="gap-0.5">
            <NavigationMenuItem>
              <NavigationMenuTrigger className="h-7 rounded-full px-3 text-xs hover:bg-secondary/70">Product</NavigationMenuTrigger>
              <NavigationMenuContent><MenuLinks items={PRODUCT_LINKS} /></NavigationMenuContent>
            </NavigationMenuItem>
            <NavigationMenuItem><NavigationMenuLink href="/pricing" className={linkClass("/pricing")}>Pricing</NavigationMenuLink></NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuTrigger className="h-7 rounded-full px-3 text-xs hover:bg-secondary/70">Resources</NavigationMenuTrigger>
              <NavigationMenuContent><MenuLinks items={RESOURCE_LINKS} /></NavigationMenuContent>
            </NavigationMenuItem>
            <NavigationMenuItem><NavigationMenuLink href="/changelog" className={linkClass("/changelog")}>Changelog</NavigationMenuLink></NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>

        <div className="hidden items-center justify-end gap-2 lg:flex">
          <ThemeToggle />
          <Link href={signedIn ? "/dashboard" : "/sign-in"} className="px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
            {signedIn ? "Dashboard" : "Sign in"}
          </Link>
          <Link
            href={signedIn ? "/dashboard" : "/sign-up"}
            className="group inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary pl-4 pr-1.5 text-xs font-semibold text-primary-foreground transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0"
          >
            {signedIn ? "Open app" : "Start free"}
            <span className="grid size-6 place-items-center rounded-full bg-primary-foreground/15 transition-transform duration-200 group-hover:translate-x-0.5">
              <ArrowUpRight className="size-3.5" />
            </span>
          </Link>
        </div>

        <div className="flex items-center justify-end gap-2 lg:hidden">
          <ThemeToggle />
          <button
            type="button"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMobileOpen((open) => !open)}
            className="grid size-9 place-items-center rounded-full border border-border/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <span className="relative block size-4">
              <Menu className={cn("absolute inset-0 size-4 transition-all duration-300", mobileOpen ? "rotate-90 opacity-0" : "rotate-0 opacity-100")} />
              <X className={cn("absolute inset-0 size-4 transition-all duration-300", mobileOpen ? "rotate-0 opacity-100" : "-rotate-90 opacity-0")} />
            </span>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div id="mobile-navigation" className="fixed inset-x-0 top-16 h-[calc(100dvh-4rem)] animate-rise overflow-y-auto border-t border-border/60 bg-background/98 px-5 py-8 backdrop-blur-2xl lg:hidden">
          <nav className="mx-auto flex max-w-md flex-col">
            {[
              { href: "/#simulation", label: "Product" },
              { href: "/pricing", label: "Pricing" },
              { href: "/docs", label: "Documentation" },
              { href: "/changelog", label: "Changelog" },
              { href: "/#security", label: "Security" },
            ].map((item, index) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="animate-rise border-b border-border/60 py-5 text-2xl font-medium tracking-[-0.03em] text-foreground"
                style={{ animationDelay: `${index * 50}ms` }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mx-auto mt-8 flex max-w-md gap-3">
            <Link href={signedIn ? "/dashboard" : "/sign-in"} onClick={() => setMobileOpen(false)} className="flex h-11 flex-1 items-center justify-center rounded-full border border-border text-sm font-medium">
              {signedIn ? "Dashboard" : "Sign in"}
            </Link>
            <Link href={signedIn ? "/dashboard" : "/sign-up"} onClick={() => setMobileOpen(false)} className="flex h-11 flex-1 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
              {signedIn ? "Open app" : "Start free"}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

export function SaasFooter() {
  return (
    <footer className="border-t border-border/60 bg-background">
      <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6">
        <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" className="flex w-fit items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-xl bg-primary text-primary-foreground"><Radar className="size-4" /></span>
              <span className="text-sm font-semibold">Velosig</span>
            </Link>
            <p className="mt-4 max-w-xs text-xs leading-relaxed text-muted-foreground">Live intent discovery and reviewed outreach for B2B teams.</p>
            <div className="mt-5 inline-flex items-center gap-2 text-[11px] text-muted-foreground">
              <ShieldCheck className="size-3.5 text-primary" /> Public data. Human-controlled outreach.
            </div>
          </div>
          {[
            { title: "Product", links: [["Intent radar", "/#simulation"], ["How it works", "/#how"], ["Pipelines", "/#pipelines"], ["Cloud Computer", "/#copilot"]] },
            { title: "Resources", links: [["Documentation", "/docs"], ["Changelog", "/changelog"], ["Pricing", "/pricing"], ["FAQ", "/#faq"]] },
            { title: "Company", links: [["Sign in", "/sign-in"], ["Start free", "/sign-up"], ["Privacy", "/privacy"], ["Terms", "/terms"]] },
          ].map((column) => (
            <div key={column.title}>
              <h3 className="text-xs font-medium text-foreground">{column.title}</h3>
              <ul className="mt-4 space-y-3 text-xs text-muted-foreground">
                {column.links.map(([label, href]) => <li key={href}><Link href={href} className="transition-colors hover:text-primary">{label}</Link></li>)}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-6 text-[11px] text-muted-foreground">
          <p>© {new Date().getFullYear()} Velosig AI Inc.</p>
          <ThemeToggle />
        </div>
      </div>
    </footer>
  );
}
