"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { KeyRound, Lock, Monitor, ShieldCheck } from "lucide-react";
import CountUp from "@/components/CountUp";
import { cn } from "@/lib/utils";

const PRIVACY_CARDS = [
  {
    icon: ShieldCheck,
    title: "Read-only discovery",
    desc: "Cloud Computer operates under a strict click allowlist—never auto-liking, auto-commenting, or auto-DMing.",
  },
  {
    icon: KeyRound,
    title: "AES-256-GCM BYOK vault",
    desc: "Your OpenAI, Gemini, Cerebras, Groq, and OpenRouter keys are encrypted at rest and never used for training.",
  },
  {
    icon: Lock,
    title: "Zero guessed emails",
    desc: "Every email is extracted from public bios, GitHub, or official /team pages and verified via live MX checks.",
  },
  {
    icon: Monitor,
    title: "Human-approved outreach",
    desc: "Every 90/10 reply and X DM queues for explicit human sign-off with daily rate caps and instant stop.",
  },
];

const CUSTOMER_QUOTES = [
  {
    photo: "https://images.pexels.com/photos/18788183/pexels-photo-18788183.jpeg?auto=compress&cs=tinysrgb&w=320",
    aspect: 0.667,
    x: 0.53,
    y: 0.38,
    zoom: 1.55,
    name: "Maya Lin",
    role: "Founder, RelayOps",
    quote:
      "Velosig caught three founders complaining about our competitor's pricing in r/SaaS. Two booked demos the same afternoon.",
  },
  {
    photo: "https://images.pexels.com/photos/36763381/pexels-photo-36763381.jpeg?auto=compress&cs=tinysrgb&w=320",
    aspect: 1.776,
    x: 0.5,
    y: 0.38,
    zoom: 1.25,
    name: "Marcus Vance",
    role: "VP Revenue, ApexMedia",
    quote:
      "Every lead links back to the live thread it came from. Having Slack alerts fire under 4 minutes changed our outbound.",
  },
  {
    photo: "https://images.pexels.com/photos/35495792/pexels-photo-35495792.jpeg?auto=compress&cs=tinysrgb&w=320",
    aspect: 0.667,
    x: 0.5,
    y: 0.3,
    zoom: 2,
    name: "Camila Duarte",
    role: "Head of Growth, StackPulse",
    quote:
      "Zero auto-spam, verified /team emails, and 90/10 drafts that actually get upvoted instead of shadowbanned.",
  },
  {
    photo: "https://images.pexels.com/photos/5088236/pexels-photo-5088236.jpeg?auto=compress&cs=tinysrgb&w=320",
    aspect: 0.667,
    x: 0.47,
    y: 0.52,
    zoom: 1,
    name: "Elena Rostova",
    role: "RevOps Lead, FinScale",
    quote:
      "Competitor engager monitoring per workspace gave our AEs warm conversations without burning a single cold domain.",
  },
];

function avatarCropStyle(aspect: number, x: number, y: number, zoom: number): CSSProperties {
  const w = Math.max(aspect, 1) * zoom * 100;
  const h = Math.max(1 / aspect, 1) * zoom * 100;
  const left = Math.min(0, Math.max(100 - w, 50 - x * w));
  const top = Math.min(0, Math.max(100 - h, 50 - y * h));
  return { width: `${w}%`, height: `${h}%`, left: `${left}%`, top: `${top}%` };
}

const METRICS = [
  { value: 12000, decimals: 0, suffix: "+", label: "signals scored across social feeds weekly" },
  { value: 4.6, decimals: 1, suffix: " hrs", label: "saved per rep each week" },
  { value: 30, decimals: 0, suffix: " sec", label: "median time to a 90/10 draft" },
  { value: 98, decimals: 0, suffix: "%", label: "MX & /team verified email accuracy" },
];

const RING_LEN = 2 * Math.PI * 24.5;

function TiltPrivacyCard({
  children,
  reducedMotion,
}: {
  children: React.ReactNode;
  reducedMotion: boolean;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  return (
    <div className="h-full [perspective:1100px]">
      <div
        ref={cardRef}
        onPointerMove={(e) => {
          const el = cardRef.current;
          if (!el || reducedMotion || e.pointerType !== "mouse") return;
          const r = el.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width;
          const y = (e.clientY - r.top) / r.height;
          el.style.setProperty("--tilt-x", `${((0.5 - y) * 7).toFixed(2)}deg`);
          el.style.setProperty("--tilt-y", `${((x - 0.5) * 7).toFixed(2)}deg`);
          el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
          el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
        }}
        onPointerLeave={() => {
          const el = cardRef.current;
          if (!el) return;
          el.style.setProperty("--tilt-x", "0deg");
          el.style.setProperty("--tilt-y", "0deg");
        }}
        style={
          {
            transform: "rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg))",
          } as CSSProperties
        }
        className="group relative flex h-full flex-col justify-between overflow-hidden rounded-[24px] border border-white/[0.09] bg-[#111513] p-6 transition-[transform,border-color] duration-300 ease-out hover:border-[#52e5ab]/45"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background:
              "radial-gradient(280px circle at var(--mx, 50%) var(--my, 50%), rgba(82, 229, 171, 0.11), transparent 70%)",
          }}
        />
        {children}
      </div>
    </div>
  );
}

export function PrivacySection({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="scroll-mt-24 pb-24 sm:pb-36">
      <div id="security" />
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-x-16">
          <h2
            id="privacy-title"
            className="max-w-[17ch] text-4xl font-medium tracking-[-0.03em] leading-[1.08] text-[#f2f4f3] sm:text-5xl"
          >
            Your accounts and keys stay yours
          </h2>
          <p className="max-w-[440px] text-[17px] leading-relaxed text-pretty text-[#9da3a0] lg:pb-1.5">
            Velosig is built for teams that cannot spam. What you discover stays private by default and under your control.
          </p>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4">
          {PRIVACY_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <TiltPrivacyCard key={card.title} reducedMotion={reducedMotion}>
                <div>
                  <span className="inline-flex size-10 items-center justify-center rounded-xl border border-[#52e5ab]/25 bg-[#0c2a20] text-[#52e5ab]">
                    <Icon className="size-4.5" strokeWidth={1.75} />
                  </span>
                  <h3 className="mt-6 text-base font-medium tracking-[-0.01em] text-white">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#9da3a0]">
                    {card.desc}
                  </p>
                </div>
              </TiltPrivacyCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function CustomersSection({ reducedMotion }: { reducedMotion: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef({ index: 0, elapsed: 0 });
  const [activeIdx, setActiveIdx] = useState(0);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);

  const count = CUSTOMER_QUOTES.length;
  const running = visible && !paused && !reducedMotion;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setVisible(entry?.isIntersecting ?? false),
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const prevElapsed = timerRef.current.index === activeIdx ? timerRef.current.elapsed : 0;
    const started = performance.now();
    const id = window.setTimeout(
      () => setActiveIdx((i) => (i + 1) % count),
      Math.max(7000 - prevElapsed, 0)
    );
    return () => {
      window.clearTimeout(id);
      timerRef.current = {
        index: activeIdx,
        elapsed: prevElapsed + performance.now() - started,
      };
    };
  }, [activeIdx, count, running]);

  return (
    <section id="customers" aria-labelledby="customers-title" className="scroll-mt-24 pb-24 sm:pb-36">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-x-16">
          <h2
            id="customers-title"
            className="max-w-[17ch] text-4xl font-medium tracking-[-0.03em] leading-[1.08] text-[#f2f4f3] sm:text-5xl"
          >
            Trusted with outbound that matters
          </h2>
          <p className="max-w-[440px] text-[17px] leading-relaxed text-pretty text-[#9da3a0] lg:pb-1.5">
            Founders, growth, and RevOps teams rely on Velosig for high-intent signals they cannot afford to miss.
          </p>
        </div>

        <div
          ref={wrapRef}
          data-running={running}
          data-visible={visible}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setPaused(true);
          }}
          onPointerLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          className="group/quotes mt-14 grid gap-10 sm:mt-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:gap-x-16"
        >
          {/* Word-by-word illuminated quote */}
          <div className="grid">
            {CUSTOMER_QUOTES.map((item, idx) => {
              const isCurrent = idx === activeIdx;
              const words = item.quote.split(" ");
              const stepMs = 4200 / words.length;
              return (
                <blockquote
                  key={item.name}
                  aria-hidden={!isCurrent}
                  className={cn(
                    "text-[clamp(1.625rem,2.9vw,2.625rem)] leading-[1.2] font-normal tracking-[-0.03em] text-pretty [grid-area:1/1]",
                    isCurrent ? (!reducedMotion ? "animate-arrive" : "text-[#f2f4f3]") : "invisible"
                  )}
                >
                  {words.map((word, wi) => (
                    <span
                      key={`${wi}-${word}`}
                      className={cn(
                        !reducedMotion &&
                          isCurrent &&
                          "animate-lit group-data-[visible=false]/quotes:[animation-play-state:paused]"
                      )}
                      style={{ animationDelay: `${wi * stepMs}ms` }}
                    >
                      {wi === 0 ? "“" : ""}
                      {word}
                      {wi === words.length - 1 ? "”" : " "}
                    </span>
                  ))}
                </blockquote>
              );
            })}
          </div>

          {/* 4 Customer Selector Buttons with SVG Progress Ring */}
          <ul className="grid gap-1.5 sm:max-lg:grid-cols-2">
            {CUSTOMER_QUOTES.map((item, idx) => {
              const isCurrent = idx === activeIdx;
              return (
                <li key={item.name}>
                  <button
                    type="button"
                    aria-pressed={isCurrent}
                    onClick={() => setActiveIdx(idx)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-4 rounded-full p-2 pr-7 text-left transition-[background-color,opacity] duration-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#52e5ab]",
                      isCurrent ? "bg-[#111513]" : "opacity-50 hover:opacity-100 focus-visible:opacity-100"
                    )}
                  >
                    <span className="relative flex size-[52px] shrink-0 items-center justify-center">
                      <svg aria-hidden="true" viewBox="0 0 52 52" className="absolute inset-0 -rotate-90">
                        {isCurrent && (
                          <circle
                            cx={26}
                            cy={26}
                            r={24.5}
                            fill="none"
                            strokeWidth={1.5}
                            strokeLinecap="round"
                            strokeDasharray={RING_LEN}
                            className={cn(
                              "stroke-[#52e5ab]",
                              !reducedMotion &&
                                "animate-ring group-data-[running=false]/quotes:[animation-play-state:paused]"
                            )}
                            style={
                              {
                                "--ring-length": RING_LEN,
                                animationDuration: "7000ms",
                              } as CSSProperties
                            }
                          />
                        )}
                      </svg>
                      <span className="relative block size-10 shrink-0 overflow-hidden rounded-full bg-white/10 after:absolute after:inset-0 after:rounded-full after:ring-1 after:ring-white/[0.08] after:ring-inset">
                        <span
                          className="absolute"
                          style={avatarCropStyle(item.aspect, item.x, item.y, item.zoom)}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.photo}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            className="size-full object-cover"
                          />
                        </span>
                      </span>
                    </span>
                    <span className="text-sm leading-5">
                      <span className="block font-medium text-white">{item.name}</span>
                      <span className="block text-[#9da3a0]">{item.role}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Bottom 4-column CountUp Metrics */}
        <div className="mt-20 grid gap-y-12 max-lg:grid-cols-2 max-lg:gap-x-6 sm:mt-28 lg:grid-cols-4 lg:gap-x-10">
          {METRICS.map((m) => (
            <dl key={m.label} className="flex flex-col">
              <dt className="order-last mt-4 max-w-[200px] text-[15px] leading-snug text-pretty text-[#9da3a0]">
                {m.label}
              </dt>
              <dd className="text-[clamp(2.25rem,3.8vw,3.5rem)] leading-none font-normal tracking-[-0.04em] text-[#f2f4f3]">
                <CountUp
                  to={m.value}
                  decimals={m.decimals}
                  suffix={m.suffix}
                  duration={1.4}
                  separator={m.value >= 1000 ? "," : ""}
                />
              </dd>
            </dl>
          ))}
        </div>
      </div>
    </section>
  );
}
