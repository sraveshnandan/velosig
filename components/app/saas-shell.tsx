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
  { href: "/integrations", label: "Integrations", desc: "Alerts, inboxes, CRM sync & BYOK AI", icon: Layers },
];

const RESOURCE_LINKS = [
  { href: "/docs", label: "Documentation", desc: "Setup, webhooks and the 90/10 playbook", icon: Sparkles },
  { href: "/changelog", label: "Changelog", desc: "Product releases and engine upgrades", icon: Bell },
  { href: "/security", label: "Security", desc: "Public data and approval safeguards", icon: ShieldCheck },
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
  // The landing and pricing pages are intentionally dark-only, so a theme toggle there would do nothing.
  const showThemeToggle = pathname !== "/" && pathname !== "/pricing";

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

        <NavigationMenu className="hidden lg:flex">
          <NavigationMenuList className="gap-1">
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
          {showThemeToggle && <ThemeToggle />}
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
          {showThemeToggle && <ThemeToggle />}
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
        <div id="mobile-navigation" className="fixed inset-x-0 top-16 h-[calc(100dvh-4rem)] animate-rise overflow-y-auto border-t border-border/60 bg-background px-5 py-8 backdrop-blur-2xl lg:hidden">
          <nav className="mx-auto flex max-w-md flex-col">
            {[
              { href: "/#simulation", label: "Product" },
              { href: "/pricing", label: "Pricing" },
              { href: "/integrations", label: "Integrations" },
              { href: "/docs", label: "Documentation" },
              { href: "/security", label: "Security" },
              { href: "/changelog", label: "Changelog" },
              { href: "/contact", label: "Contact" },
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
  const columns = [
    {
      title: "Product",
      links: [
        ["Overview", "/#product"],
        ["How it works", "/#how-it-works"],
        ["Integrations", "/#integrations"],
        ["Privacy", "/#privacy"],
        ["Pricing", "/#pricing"],
        ["Questions", "/#faq"],
      ],
    },
    {
      title: "Company",
      links: [
        ["Customers", "/#customers"],
        ["Sign in", "/sign-in"],
        ["Start free", "/sign-up"],
        ["Contact", "/contact"],
      ],
    },
    {
      title: "Resources",
      links: [
        ["Documentation", "/docs"],
        ["Changelog", "/changelog"],
        ["Security", "/security"],
        ["Integrations", "/integrations"],
      ],
    },
    {
      title: "Legal",
      links: [
        ["Privacy", "/privacy"],
        ["Terms", "/terms"],
        ["Billing", "/billing"],
      ],
    },
  ];

  return (
    <footer className="overflow-hidden bg-[#030605] pt-20 text-[#f2f4f3] sm:pt-24">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        <div className="grid gap-12 lg:grid-cols-[1.5fr_repeat(4,minmax(0,1fr))]">
          <div>
            <Link href="/#top" className="inline-flex items-center gap-2.5 text-[17px] font-medium tracking-[-0.03em] text-white">
              <svg viewBox="0 0 64 64" className="size-[22px]" fill="none" aria-hidden="true">
                <circle cx="32" cy="32" r="24" stroke="#52e5ab" strokeWidth="3.5" strokeOpacity="0.4" />
                <circle cx="32" cy="32" r="14.5" stroke="#52e5ab" strokeWidth="3.5" strokeOpacity="0.8" />
                <circle cx="32" cy="32" r="5" fill="#52e5ab" />
                <path d="M32 32L48 16" stroke="#52e5ab" strokeWidth="3.5" strokeLinecap="round" />
              </svg>
              <span>Velosig</span>
            </Link>
            <p className="mt-4 max-w-[26ch] text-sm leading-relaxed text-[#9da3a0]">
              The AI intent workspace that discovers buyers, verifies emails, and drafts 90/10 replies.
            </p>
          </div>

          {columns.map((column) => (
            <div key={column.title}>
              <p className="text-[13px] font-medium text-white">{column.title}</p>
              <ul className="mt-4 space-y-3 text-[13px] text-[#9da3a0]">
                {column.links.map(([label, href]) => (
                  <li key={label}>
                    <Link href={href} className="transition-colors hover:text-white">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-16 flex flex-wrap items-center justify-between gap-4 text-xs text-[#9da3a0]">
          <p>&copy; {new Date().getFullYear()} Velosig AI Inc. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <a
              href="https://x.com"
              target="_blank"
              rel="noreferrer"
              aria-label="Velosig on X"
              className="transition-colors hover:text-white"
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noreferrer"
              aria-label="Velosig on LinkedIn"
              className="transition-colors hover:text-white"
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
              </svg>
            </a>
            <a
              href="https://github.com"
              target="_blank"
              rel="noreferrer"
              aria-label="Velosig on GitHub"
              className="transition-colors hover:text-white"
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
                />
              </svg>
            </a>
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none mt-10 -mb-[0.14em] overflow-hidden bg-gradient-to-b from-white/[0.085] to-transparent bg-clip-text text-center text-[23vw] leading-[0.78] font-semibold tracking-[-0.045em] text-transparent select-none"
      >
        Velosig
      </div>
    </footer>
  );
}
