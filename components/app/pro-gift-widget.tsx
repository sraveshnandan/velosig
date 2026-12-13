"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Gift, Sparkles, X } from "lucide-react";
import { ProRequestForm } from "@/components/app/pro-request-form";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const PRO_PERKS = [
  "10 intent scans / day",
  "Up to 100 leads / search",
  "Competitor post engagers",
  "Automated schedules & webhooks",
];

export function ProGiftWidget({
  inline = false,
  signedIn = false,
  isPro = false,
  hasRequestedPro = false,
}: {
  inline?: boolean;
  signedIn?: boolean;
  isPro?: boolean;
  hasRequestedPro?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (isPro || hasRequestedPro || dismissed || (submitted && !open)) return null;

  return (
    <>
      <style>{`
        @keyframes velosig-gift-float {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-6px) rotate(-1.5deg); }
        }
        @keyframes velosig-sparkle-twinkle {
          0%, 100% { opacity: 0.25; transform: scale(0.75); }
          50% { opacity: 1; transform: scale(1.15); }
        }
        .velosig-gift-bob {
          animation: velosig-gift-float 3.4s ease-in-out infinite;
        }
        .velosig-sparkle-1 {
          animation: velosig-sparkle-twinkle 2.2s ease-in-out infinite;
        }
        .velosig-sparkle-2 {
          animation: velosig-sparkle-twinkle 2.6s ease-in-out 0.6s infinite;
        }
        .velosig-sparkle-3 {
          animation: velosig-sparkle-twinkle 2.4s ease-in-out 1.2s infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .velosig-gift-bob,
          .velosig-sparkle-1,
          .velosig-sparkle-2,
          .velosig-sparkle-3 {
            animation: none;
          }
        }
      `}</style>

      {inline ? (
        <div className="flex items-center justify-center gap-2 px-4 pb-6">
          <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border bg-card px-4 text-sm font-medium hover:bg-secondary">
            <Gift className="size-4 text-primary" /> Request Pro access
          </button>
          <button type="button" aria-label="Dismiss Pro gift widget" onClick={() => setDismissed(true)}
            className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary">
            <X className="size-4" />
          </button>
        </div>
      ) : (
      <div className="group fixed right-3 bottom-3 z-40 sm:right-6 sm:bottom-6">
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss Pro gift widget"
          className="absolute -top-1 -right-1 z-10 flex size-6 items-center justify-center rounded-full border border-border/70 bg-background/90 text-muted-foreground opacity-100 shadow-sm [@media(hover:hover)]:opacity-0 backdrop-blur-sm transition-opacity duration-200 hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100"
        >
          <X className="size-3" />
        </button>

        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Pro plan request surprise"
          aria-haspopup="dialog"
          className="relative flex size-16 cursor-pointer items-center justify-center rounded-3xl bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:size-20"
        >
          {/* Floating hover label */}
          <span className="pointer-events-none absolute top-1/2 right-[calc(100%+6px)] hidden -translate-y-1/2 translate-x-2 items-center gap-1.5 rounded-xl border border-primary/25 bg-card/95 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-foreground opacity-0 shadow-lg backdrop-blur-md transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 sm:flex">
            <Sparkles className="size-3.5 text-primary" />
            Unlock Pro Access
          </span>

          {/* Ambient emerald glow */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 rounded-full bg-primary/25 blur-xl transition-transform duration-300 group-hover:scale-125 group-hover:bg-primary/35"
          />

          {/* Animated 3D-styled Gift Box */}
          <span className="velosig-gift-bob relative block size-14 transition-transform duration-300 ease-out group-hover:scale-110 group-active:scale-95 sm:size-16">
            <svg
              viewBox="0 0 120 120"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="size-full drop-shadow-[0_12px_20px_rgba(0,0,0,0.55)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="giftBoxFront" x1="22" y1="54" x2="64" y2="108" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#f8fafc" />
                  <stop offset="1" stopColor="#cbd5e1" />
                </linearGradient>
                <linearGradient id="giftBoxSide" x1="60" y1="54" x2="98" y2="104" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#e2e8f0" />
                  <stop offset="1" stopColor="#94a3b8" />
                </linearGradient>
                <linearGradient id="giftLidTop" x1="20" y1="34" x2="100" y2="62" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#ffffff" />
                  <stop offset="1" stopColor="#dbe4ee" />
                </linearGradient>
                <linearGradient id="giftRibbon" x1="40" y1="22" x2="80" y2="106" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#4ade80" />
                  <stop offset="1" stopColor="#16a34a" />
                </linearGradient>
                <linearGradient id="giftRibbonDark" x1="56" y1="38" x2="82" y2="104" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#22c55e" />
                  <stop offset="1" stopColor="#15803d" />
                </linearGradient>
              </defs>

              {/* Sparkles */}
              <circle cx="18" cy="54" r="2.2" fill="#4ade80" className="velosig-sparkle-1" />
              <circle cx="102" cy="46" r="2.4" fill="#86efac" className="velosig-sparkle-2" />
              <circle cx="96" cy="88" r="1.8" fill="#4ade80" className="velosig-sparkle-3" />
              <path
                d="M24 30L25.6 34.4L30 36L25.6 37.6L24 42L22.4 37.6L18 36L22.4 34.4L24 30Z"
                fill="#86efac"
                className="velosig-sparkle-2"
              />

              {/* Box Body Left Face */}
              <path d="M24 56L60 68V106L24 92V56Z" fill="url(#giftBoxFront)" />
              {/* Box Body Right Face */}
              <path d="M96 56L60 68V106L96 92V56Z" fill="url(#giftBoxSide)" />

              {/* Vertical Ribbons on Body */}
              <path d="M38 60.5L47 63.5V101L38 97.5V60.5Z" fill="url(#giftRibbon)" />
              <path d="M82 60.5L73 63.5V101L82 97.5V60.5Z" fill="url(#giftRibbonDark)" />

              {/* Subtle Lid Shadow */}
              <path d="M24 56L60 68L96 56V61L60 73L24 61V56Z" fill="#0f172a" fillOpacity="0.14" />

              {/* Lid Top */}
              <path d="M18 46L60 33L102 46L60 59L18 46Z" fill="url(#giftLidTop)" />
              {/* Lid Left Lip */}
              <path d="M18 46L60 59V68L18 55V46Z" fill="#e2e8f0" />
              {/* Lid Right Lip */}
              <path d="M102 46L60 59V68L102 55V46Z" fill="#cbd5e1" />

              {/* Ribbons on Lid */}
              <path d="M35 51.3L77 38.2L85 40.7L43 53.8L35 51.3Z" fill="url(#giftRibbon)" />
              <path d="M85 51.3L43 38.2L35 40.7L77 53.8L85 51.3Z" fill="url(#giftRibbonDark)" />
              <path d="M35 51.3L43 53.8V62.8L35 60.3V51.3Z" fill="url(#giftRibbon)" />
              <path d="M85 51.3L77 53.8V62.8L85 60.3V51.3Z" fill="url(#giftRibbonDark)" />

              {/* 3D Bow Loops */}
              <path
                d="M60 42C51 39 40 31 43 24C46 18 56 26 60 38Z"
                fill="url(#giftRibbon)"
              />
              <path
                d="M60 42C69 39 80 31 77 24C74 18 64 26 60 38Z"
                fill="url(#giftRibbonDark)"
              />
              {/* Bow Center Knot */}
              <ellipse cx="60" cy="40" rx="5.5" ry="4" fill="#4ade80" />
            </svg>
          </span>
        </button>
      </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-border/80 bg-card sm:max-w-lg">
          <DialogHeader>
            <div className="mb-1 flex items-center gap-2">
              <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary">
                <Gift className="mr-1 size-3" />
                Pro Surprise
              </Badge>
            </div>
            <DialogTitle className="text-xl">Unlock Velosig Pro Access</DialogTitle>
            <DialogDescription>
              Request an upgrade from the Free plan to unlock full-scale intent discovery and automation.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/60 bg-background/60 p-3">
            {PRO_PERKS.map((perk) => (
              <div key={perk} className="flex items-center gap-2 text-xs text-muted-foreground">
                <Check className="size-3.5 shrink-0 text-primary" />
                <span>{perk}</span>
              </div>
            ))}
          </div>

          {signedIn ? (
            <div className="pt-1">
              <ProRequestForm onSubmitted={() => setSubmitted(true)} />
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border border-border/60 bg-background/40 p-4">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Sign in or create a free Velosig account to submit your Pro access request. Requests are reviewed and approved directly for your workspace.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Link href="/sign-up" className={buttonVariants({ className: "flex-1" })} onClick={() => setOpen(false)}>
                  Create account <ArrowRight className="size-4" />
                </Link>
                <Link href="/sign-in" className={buttonVariants({ variant: "outline" })} onClick={() => setOpen(false)}>
                  Sign in
                </Link>
              </div>
              <div className="text-center">
                <Link
                  href="/pricing"
                  onClick={() => setOpen(false)}
                  className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Compare Free vs Pro limits
                </Link>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
