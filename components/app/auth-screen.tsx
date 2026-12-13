"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Logo, PlatformIcon, ScoreBadge } from "@/components/app/brand";
import { signInAction, signUpAction, devSignInAction } from "@/app/actions/auth";
import type { Platform } from "@/lib/mock-data";

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.6 6.7 2.6 12s4.2 9.5 9.4 9.5c5.4 0 9-3.8 9-9.2 0-.6-.07-1.1-.16-1.6H12z" />
  </svg>
);

const inputClass = "h-11 pl-10 text-base sm:text-sm";

function parseUrlError(raw: string | null): string | null {
  if (!raw) return null;
  if (raw === "oauth" || raw === "oauth_failed") return "Google sign-in could not be completed. Please try again.";
  if (raw === "missing_token") return "No sign-in token was returned.";
  try {
    const parsed = JSON.parse(raw) as { message?: string };
    if (parsed?.message) return parsed.message;
  } catch {
    // plain string
  }
  return raw;
}

export function AuthScreen({ mode, initialError }: { mode: "sign-in" | "sign-up"; initialError?: string }) {
  const isSignUp = mode === "sign-up";
  const [state, formAction, pending] = useActionState(isSignUp ? signUpAction : signInAction, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const urlError = parseUrlError(initialError ?? null);

  return (
    <div className="dark relative min-h-screen overflow-x-clip bg-[#030605] text-[#f2f4f3] selection:bg-[#52e5ab]/25">
      {/* Landing-page ambience: emerald glow + faint radar grid */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(ellipse_55%_45%_at_60%_0%,rgba(82,229,171,0.13),transparent_72%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-grid opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_15%,transparent_75%)]"
      />

      <div className="relative grid min-h-dvh grid-cols-1 lg:grid-cols-[1fr_1.1fr]">
        {/* Form column */}
        <div className="relative flex min-w-0 flex-col px-4 py-6 sm:px-10">
          <div className="flex items-center justify-between">
            <Link href="/" aria-label="Velosig home"><Logo /></Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-[#9da3a0] transition-colors hover:text-[#f2f4f3]"
            >
              <ArrowLeft className="size-4" /> Home
            </Link>
          </div>

          <div className="flex flex-1 items-center justify-center py-12">
            <div className="w-full min-w-0 max-w-[440px] animate-rise">
              <div className="rounded-[26px] border border-white/[0.1] bg-[#0b100e]/80 p-5 min-[375px]:p-7 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-8">
                <span className="app-eyebrow">{isSignUp ? "Free plan · no card" : "Account access"}</span>
                <h1 className="mt-5 text-4xl font-medium leading-[1.05] tracking-[-0.045em]">
                  {isSignUp ? (
                    <>Create your <span className="text-gradient">account.</span></>
                  ) : (
                    <>Welcome <span className="text-gradient">back.</span></>
                  )}
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-[#9da3a0]">
                  {isSignUp
                    ? "Start finding people who already need what you sell. Free plan, no card required."
                    : "Sign in to see what Velosig found for you."}
                </p>

                {/* Plain <a>: /auth/google is a route handler that redirects to Google, not a client-side page. */}
                <a
                  href="/auth/google"
                  className={buttonVariants({ variant: "outline", className: "mt-7 h-11 w-full text-sm" })}
                >
                  <GoogleIcon /> Continue with Google
                </a>

                {process.env.NODE_ENV !== "production" && (
                  <form action={devSignInAction} className="mt-2.5">
                    <Button type="submit" variant="secondary" className="h-auto min-h-9 w-full whitespace-normal py-2 text-xs font-semibold">
                      ⚡ 1-Click Dev Sign-In (Sravesh Nandan)
                    </Button>
                  </form>
                )}

                <div className="my-6 flex items-center gap-3 text-[11px] uppercase tracking-[0.16em] text-[#9da3a0]">
                  <span className="h-px flex-1 bg-white/10" /> or with email <span className="h-px flex-1 bg-white/10" />
                </div>

                <form action={formAction} className="space-y-4">
                  {isSignUp && (
                    <Field id="name" label="Full name" icon={User}>
                      <Input id="name" name="name" placeholder="Ada Lovelace" autoComplete="name" required className={inputClass} />
                    </Field>
                  )}
                  <Field id="email" label="Email" icon={Mail}>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="you@company.com"
                      autoComplete="email"
                      required
                      className={inputClass}
                    />
                  </Field>
                  <Field id="password" label="Password" icon={Lock} hint={isSignUp ? "At least 8 characters" : undefined}>
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder={isSignUp ? "Create a password" : "Your password"}
                      autoComplete={isSignUp ? "new-password" : "current-password"}
                      minLength={isSignUp ? 8 : undefined}
                      required
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-md text-[#9da3a0] transition-colors hover:bg-white/5 hover:text-[#f2f4f3]"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </Field>

                  {(state?.error || urlError) && (
                    <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      {state?.error || urlError}
                    </p>
                  )}

                  <Button type="submit" className="group h-11 w-full text-sm glow-primary" disabled={pending}>
                    {pending ? <Spinner /> : null}
                    {isSignUp ? "Create account" : "Sign in"}
                    {!pending && <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />}
                  </Button>
                </form>
              </div>

              <p className="mt-6 text-center text-sm text-[#9da3a0]">
                {isSignUp ? "Already have an account? " : "New to Velosig? "}
                <Link
                  href={isSignUp ? "/sign-in" : "/sign-up"}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {isSignUp ? "Sign in" : "Create an account"}
                </Link>
              </p>
            </div>
          </div>

          <p className="text-center text-xs text-[#9da3a0]/80">
            Public data only. Velosig never posts or messages on your behalf.
          </p>
        </div>

        {/* Showcase column */}
        <Showcase />
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  icon: Icon,
  hint,
  children,
}: {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        {hint && <span className="text-xs text-[#9da3a0]">{hint}</span>}
      </div>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#9da3a0]" />
        {children}
      </div>
    </div>
  );
}

const LEADS: { platform: Platform; author: string; text: string; score: number }[] = [
  { platform: "reddit", author: "r/SaaS · u/dana_builds", text: "Any tool that finds people actually asking for a CRM like ours?", score: 92 },
  { platform: "hackernews", author: "Ask HN · mkessler", text: "How are founders finding their first 50 customers?", score: 78 },
  { platform: "bluesky", author: "@priya.dev", text: "Looking for a simpler analytics stack, open to recs", score: 64 },
];

function Showcase() {
  return (
    <aside className="relative hidden overflow-hidden border-l border-white/[0.08] bg-[#050908] lg:flex lg:flex-col lg:justify-center lg:px-14 xl:px-20">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid opacity-70 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]" />
      <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 size-[520px] rounded-full bg-[#52e5ab]/10 blur-[120px]" />

      {/* Radar */}
      <div aria-hidden className="absolute right-12 top-12 size-40">
        <div className="absolute inset-0 rounded-full border border-[#52e5ab]/20" />
        <div className="absolute inset-6 rounded-full border border-[#52e5ab]/15" />
        <div className="absolute inset-12 rounded-full border border-[#52e5ab]/10" />
        <div className="absolute inset-0 animate-radar rounded-full bg-[conic-gradient(from_0deg,transparent_75%,rgba(82,229,171,0.35))]" />
        <span className="absolute left-[30%] top-[28%] size-1.5 rounded-full bg-[#52e5ab] animate-ping-slow" />
        <span className="absolute left-[66%] top-[60%] size-1.5 rounded-full bg-[#52e5ab]" />
      </div>

      <div className="relative max-w-lg">
        <h2 className="text-4xl font-medium leading-[1.05] tracking-[-0.045em]">
          Your next customers are <span className="text-gradient">already posting.</span>
        </h2>
        <p className="mt-4 text-[15px] leading-relaxed text-[#9da3a0]">
          Velosig scans Reddit, Hacker News, Bluesky, GitHub and the web for buying intent, scores every lead
          and drafts the outreach.
        </p>

        <div className="mt-10 rounded-2xl border border-white/[0.1] bg-[#0b100e]/80 p-4 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <span className="relative flex size-2">
                <span className="absolute inset-0 rounded-full bg-primary animate-ping-slow" />
                <span className="relative size-2 rounded-full bg-primary" />
              </span>
              Velosig is hunting…
            </div>
            <span className="font-mono text-xs text-[#9da3a0]">23 leads found</span>
          </div>
          <ul className="mt-3 space-y-2.5">
            {LEADS.map((lead, i) => (
              <li
                key={lead.author}
                className="animate-rise rounded-xl border border-white/[0.08] bg-white/[0.03] p-3"
                style={{ animationDelay: `${200 + i * 150}ms` }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <PlatformIcon platform={lead.platform} />
                    <span className="truncate text-xs text-[#9da3a0]">{lead.author}</span>
                  </div>
                  <ScoreBadge score={lead.score} />
                </div>
                <p className="mt-2 text-sm leading-snug">{lead.text}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#9da3a0]">
          {["Intent-scored leads", "Public emails only", "Reply, DM & email drafts"].map((t) => (
            <span key={t} className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-primary" /> {t}
            </span>
          ))}
        </div>
      </div>
    </aside>
  );
}
