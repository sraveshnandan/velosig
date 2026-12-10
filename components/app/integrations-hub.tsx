"use client";

import type { CSSProperties } from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  HubSpotLogo,
  InstantlyLogo,
  ResendLogo,
  SendGridLogo,
  SlackLogo,
  SmartleadLogo,
  TelegramLogo,
} from "@/components/app/company-logos";
import { cn } from "@/lib/utils";

function RedditLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#FF4500" />
      <path
        d="M19.2 12a1.6 1.6 0 0 0-2.72-1.14 7.77 7.77 0 0 0-4.22-1.33l.72-3.39 2.35.5a1.15 1.15 0 1 0 .14-.9l-2.63-.56a.46.46 0 0 0-.54.35l-.81 3.8a7.83 7.83 0 0 0-4.3 1.33A1.6 1.6 0 1 0 5.4 13.4a3.1 3.1 0 0 0-.04.5c0 2.58 3 4.67 6.64 4.67s6.64-2.09 6.64-4.67a3.1 3.1 0 0 0-.04-.5A1.6 1.6 0 0 0 19.2 12ZM8.8 13.1a1.15 1.15 0 1 1 2.3 0 1.15 1.15 0 0 1-2.3 0Zm6.43 3.04a4.23 4.23 0 0 1-3.23.96 4.23 4.23 0 0 1-3.23-.96.42.42 0 1 1 .58-.61 3.43 3.43 0 0 0 2.65.74 3.43 3.43 0 0 0 2.65-.74.42.42 0 0 1 .58.61Zm-.2-1.89a1.15 1.15 0 1 1 0-2.3 1.15 1.15 0 0 1 0 2.3Z"
        fill="white"
      />
    </svg>
  );
}

function XBrandLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"
        fill="white"
      />
    </svg>
  );
}

function GitHubBrandLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
        fill="white"
      />
    </svg>
  );
}

function HackerNewsLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect width="24" height="24" rx="5" fill="#FF6600" />
      <path d="M7.5 6.5h2.1l2.4 5.1 2.4-5.1h2.1l-3.6 7v4.5h-1.8v-4.5l-3.6-7Z" fill="white" />
    </svg>
  );
}

function BlueskyLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M5.77 4.43C8.32 6.35 11.07 10.24 12 12.16c.93-1.92 3.68-5.81 6.23-7.73C20.09 3.04 23 1.96 23 5.29c0 .66-.38 5.58-.6 6.37-.78 2.79-3.61 3.5-6.13 3.07 4.41.75 5.53 3.24 3.11 5.73-4.61 4.74-6.62-1.19-7.14-2.7-.09-.27-.14-.4-.24-.4-.1 0-.15.13-.24.4-.52 1.51-2.53 7.44-7.14 2.7-2.42-2.49-1.3-4.98 3.11-5.73-2.52.43-5.35-.28-6.13-3.07C1.38 10.87 1 5.95 1 5.29c0-3.33 2.91-2.25 4.77-.86Z"
        fill="#0085FF"
      />
    </svg>
  );
}

type Point = [number, number];

interface HubLayout {
  axis: "x" | "y";
  width: number;
  height: number;
  tile: number;
  hub: Point;
  hubSize: number;
  strings: Array<[Point, Point, Point]>;
}

const DESKTOP_LAYOUT: HubLayout = {
  axis: "x",
  width: 1000,
  height: 380,
  tile: 64,
  hub: [500, 190],
  hubSize: 104,
  strings: [
    [
      [165, 0],
      [330, 90],
      [448, 170],
    ],
    [
      [0, 190],
      [165, 190],
      [448, 190],
    ],
    [
      [165, 380],
      [330, 290],
      [448, 210],
    ],
    [
      [835, 0],
      [670, 90],
      [552, 170],
    ],
    [
      [1000, 190],
      [835, 190],
      [552, 190],
    ],
    [
      [835, 380],
      [670, 290],
      [552, 210],
    ],
  ],
};

const MOBILE_LAYOUT: HubLayout = {
  axis: "y",
  width: 264,
  height: 608,
  tile: 48,
  hub: [132, 304],
  hubSize: 88,
  strings: [
    [
      [24, 96],
      [72, 192],
      [116, 260],
    ],
    [
      [132, 0],
      [132, 96],
      [132, 260],
    ],
    [
      [240, 96],
      [192, 192],
      [148, 260],
    ],
    [
      [24, 512],
      [72, 416],
      [116, 348],
    ],
    [
      [132, 608],
      [132, 512],
      [132, 348],
    ],
    [
      [240, 512],
      [192, 416],
      [148, 348],
    ],
  ],
};

const PULSE_LAYERS = [
  { length: 0.26, width: 1.5, opacity: 0.28 },
  { length: 0.14, width: 2, opacity: 0.55 },
  { length: 0.05, width: 3, opacity: 1 },
];

const RING_OFFSETS = [16, 32];

interface IntegrationNode {
  name: string;
  renderIcon: (className: string) => React.ReactNode;
}

const VELOSIG_INTEGRATIONS: IntegrationNode[] = [
  // Left top string: outer, inner
  { name: "Reddit", renderIcon: (c) => <RedditLogo className={c} /> },
  { name: "Slack", renderIcon: (c) => <SlackLogo className={c} /> },
  // Left mid string: outer, inner
  { name: "X / Twitter", renderIcon: (c) => <XBrandLogo className={c} /> },
  { name: "GitHub", renderIcon: (c) => <GitHubBrandLogo className={c} /> },
  // Left bottom string: outer, inner
  { name: "Hacker News", renderIcon: (c) => <HackerNewsLogo className={c} /> },
  { name: "Bluesky", renderIcon: (c) => <BlueskyLogo className={c} /> },
  // Right top string: outer, inner
  { name: "Instantly", renderIcon: (c) => <InstantlyLogo className={c} /> },
  { name: "Smartlead", renderIcon: (c) => <SmartleadLogo className={c} /> },
  // Right mid string: outer, inner
  { name: "SendGrid", renderIcon: (c) => <SendGridLogo className={c} /> },
  { name: "Resend", renderIcon: (c) => <ResendLogo className={c} /> },
  // Right bottom string: outer, inner
  { name: "Telegram", renderIcon: (c) => <TelegramLogo className={c} /> },
  { name: "HubSpot", renderIcon: (c) => <HubSpotLogo className={c} /> },
];

function tangentAt(axis: "x" | "y", pts: Point[], idx: number): Point {
  const prev = pts[idx - 1];
  const curr = pts[idx];
  const next = pts[idx + 1];
  if (!curr) return [0, 0];
  if (prev && next) {
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    return [dx / len, dy / len];
  }
  const other = next ?? prev ?? curr;
  const dir = next ? 1 : -1;
  return axis === "x"
    ? [Math.sign(other[0] - curr[0]) * dir, 0]
    : [0, Math.sign(other[1] - curr[1]) * dir];
}

function cubicLength(p0: Point, p1: Point, p2: Point, p3: Point): number {
  let len = 0;
  let prev = p0;
  for (let i = 1; i <= 24; i += 1) {
    const t = i / 24;
    const u = 1 - t;
    const pt: Point = [
      u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
      u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1],
    ];
    len += Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
    prev = pt;
  }
  return len;
}

const uCalc = (n: number) => `calc(var(--u) * ${n})`;
const sec = (n: number) => `${n.toFixed(2)}s`;

function HubDiagram({
  layout,
  shown,
  reducedMotion,
  className,
}: {
  layout: HubLayout;
  shown: boolean;
  reducedMotion: boolean;
  className?: string;
}) {
  const gradPrefix = useId();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { axis, width, height, tile, hub, hubSize, strings } = layout;
  const isVertical = axis === "y";
  const animate = shown && !reducedMotion;

  const posStyle = ([x, y]: Point): CSSProperties => ({
    left: `${(x / width) * 100}%`,
    top: `${(y / height) * 100}%`,
  });

  const computedStrings = useMemo(
    () =>
      strings.map((points, index) => {
        const cycle = 4.4 + (index % 3) * 0.7;
        const start = 1.5 + 0.8 * index;
        const travel = (0.7 * cycle) / 1.3;
        let path = "";
        const segLens: number[] = [];

        points.forEach((pt, pi) => {
          const prev = points[pi - 1];
          if (!prev) {
            path = `M${pt[0]} ${pt[1]}`;
            return;
          }
          const handle = 0.42 * Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
          const t0 = tangentAt(axis, points, pi - 1);
          const t1 = tangentAt(axis, points, pi);
          const c1: Point = [prev[0] + t0[0] * handle, prev[1] + t0[1] * handle];
          const c2: Point = [pt[0] - t1[0] * handle, pt[1] - t1[1] * handle];
          path += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${pt[0]} ${pt[1]}`;
          segLens.push(cubicLength(prev, c1, c2, pt));
        });

        const total = segLens.reduce((acc, v) => acc + v, 0) || 1;
        return {
          points,
          index,
          cycle,
          start,
          travel,
          path,
          marks: [0, (segLens[0] ?? 0) / total],
        };
      }),
    [axis, strings]
  );

  return (
    <div className={cn("[container-type:inline-size]", className)}>
      <div
        style={
          {
            "--u": `calc(100cqw / ${width + tile})`,
            padding: uCalc(tile / 2),
          } as CSSProperties
        }
      >
        <div className="relative" style={{ aspectRatio: `${width} / ${height}` }}>
          {/* Circuit Strings SVG */}
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${width} ${height}`}
            fill="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            <defs>
              {computedStrings.map(({ points, index }) => {
                const [pStart, , pEnd] = points;
                return (
                  <linearGradient
                    key={index}
                    id={`${gradPrefix}-${index}`}
                    gradientUnits="userSpaceOnUse"
                    x1={pStart[0]}
                    y1={isVertical ? pStart[1] : 0}
                    x2={isVertical ? pStart[0] : pEnd[0]}
                    y2={isVertical ? pEnd[1] : 0}
                  >
                    <stop offset="0" stopOpacity="0.24" className="[stop-color:#52e5ab]" />
                    <stop offset="1" stopOpacity="0.85" className="[stop-color:#52e5ab]" />
                  </linearGradient>
                );
              })}
            </defs>

            {computedStrings.map(({ path, index, cycle, start }) => (
              <g key={index}>
                <path
                  d={path}
                  pathLength={1}
                  strokeDasharray={1}
                  strokeDashoffset={shown ? 0 : 1}
                  strokeWidth={1.5}
                  stroke={`url(#${gradPrefix}-${index})`}
                  className="transition-[stroke-dashoffset] ease-out"
                  style={{
                    transitionDuration: `${reducedMotion ? 0 : 1500}ms`,
                    transitionDelay: `${reducedMotion ? 0 : 110 * index}ms`,
                  }}
                />
                <path
                  d={path}
                  strokeWidth={1.5}
                  className={cn(
                    "stroke-[#52e5ab] transition-opacity duration-300",
                    hoveredIdx === index ? "opacity-75" : "opacity-0"
                  )}
                />
                {animate &&
                  PULSE_LAYERS.map((pulse) => (
                    <path
                      key={pulse.length}
                      d={path}
                      pathLength={1}
                      strokeDasharray={`${pulse.length} 3`}
                      strokeWidth={pulse.width}
                      strokeLinecap="round"
                      opacity={pulse.opacity}
                      className="animate-travel stroke-[#52e5ab]"
                      style={
                        {
                          "--dash": pulse.length,
                          animationDuration: sec(cycle),
                          animationDelay: sec(start),
                        } as CSSProperties
                      }
                    />
                  ))}
              </g>
            ))}
          </svg>

          {/* Integration Tiles */}
          <ul>
            {computedStrings.flatMap(({ points, index, marks, cycle, start, travel }) =>
              marks.map((mark, slotIdx) => {
                const nodeIdx = 2 * index + slotIdx;
                const node = VELOSIG_INTEGRATIONS[nodeIdx];
                const pt = points[slotIdx];
                if (!node || !pt) return null;

                return (
                  <li
                    key={node.name}
                    onMouseEnter={() => setHoveredIdx(index)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className={cn(
                      "group absolute -translate-x-1/2 -translate-y-1/2 transition-[opacity,scale] duration-700 ease-out",
                      shown ? "scale-100 opacity-100" : "scale-90 opacity-0"
                    )}
                    style={{
                      ...posStyle(pt),
                      transitionDelay: `${reducedMotion ? 0 : 60 * nodeIdx}ms`,
                    }}
                  >
                    <span
                      className="relative flex items-center justify-center border border-white/[0.09] bg-[#111513] shadow-[0_18px_36px_-22px_rgba(0,0,0,0.7)] transition-[border-color] duration-300 group-hover:border-[#52e5ab]/60"
                      style={{
                        width: uCalc(tile),
                        height: uCalc(tile),
                        borderRadius: uCalc(0.3 * tile),
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[inherit] bg-gradient-to-b from-white/[0.07] to-transparent"
                      />
                      <span
                        className="relative flex items-center justify-center text-[#f2f4f3]"
                        style={{
                          width: uCalc(0.44 * tile),
                          height: uCalc(0.44 * tile),
                        }}
                      >
                        {node.renderIcon("size-full")}
                      </span>
                      {animate && (
                        <span
                          aria-hidden="true"
                          className="animate-flash absolute -inset-px rounded-[inherit] border border-[#52e5ab]/80 shadow-[0_0_26px_-6px_#52e5ab]"
                          style={{
                            animationDuration: sec(cycle),
                            animationDelay: sec(start + travel * mark),
                          }}
                        />
                      )}
                    </span>
                    <span
                      className={cn(
                        "absolute top-full left-1/2 mt-2.5 -translate-x-1/2 text-xs leading-none whitespace-nowrap text-[#9da3a0] transition-colors duration-300 group-hover:text-white",
                        isVertical && "sr-only"
                      )}
                    >
                      {node.name}
                    </span>
                  </li>
                );
              })
            )}
          </ul>

          {/* Central Glowing Velosig Hub */}
          <div
            className={cn(
              "absolute -translate-x-1/2 -translate-y-1/2 transition-[opacity,scale] duration-700 ease-out",
              shown ? "scale-100 opacity-100" : "scale-90 opacity-0"
            )}
            style={{
              ...posStyle(hub),
              width: uCalc(hubSize),
              height: uCalc(hubSize),
            }}
          >
            {RING_OFFSETS.map((off, ringIdx) => (
              <span
                key={off}
                aria-hidden="true"
                className="absolute border border-[#52e5ab]"
                style={{
                  inset: uCalc(-off),
                  borderRadius: uCalc(30 + off),
                  opacity: 0.26 / (ringIdx + 1),
                }}
              />
            ))}
            {animate && (
              <span
                aria-hidden="true"
                className="animate-ripple absolute border border-[#52e5ab]"
                style={
                  {
                    "--ripple-from": uCalc(30),
                    "--ripple-to": uCalc(74),
                    "--ripple-reach": uCalc(-44),
                    animationDelay: sec(3.7),
                  } as CSSProperties
                }
              />
            )}
            <span
              className="relative flex size-full items-center justify-center overflow-hidden border border-[#52e5ab]/40 bg-[#030605] text-white shadow-[0_0_70px_-16px_#52e5ab]"
              style={{ borderRadius: uCalc(30) }}
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(circle_at_50%_125%,rgba(82,229,171,0.42),transparent_72%)]"
              />
              <span
                aria-hidden="true"
                className="absolute inset-x-[22%] top-0 h-px bg-gradient-to-r from-transparent via-[#52e5ab] to-transparent"
              />
              <svg viewBox="0 0 64 64" className="relative size-[52%]" fill="none" aria-hidden="true">
                <circle cx="32" cy="32" r="24" stroke="#52e5ab" strokeWidth="3" strokeOpacity="0.38" />
                <circle cx="32" cy="32" r="14.5" stroke="#52e5ab" strokeWidth="3" strokeOpacity="0.75" />
                <circle cx="32" cy="32" r="5" fill="#52e5ab" />
                <path d="M32 32L48 16" stroke="#52e5ab" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </span>
          </div>

          {/* Hub Entry Dots */}
          {computedStrings.map(({ points, index, cycle, start, travel }) => (
            <span
              key={index}
              aria-hidden="true"
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#52e5ab]"
              style={{
                ...posStyle(points[2]),
                width: uCalc(7),
                height: uCalc(7),
              }}
            >
              {animate && (
                <span
                  className="animate-flash absolute -inset-[70%] rounded-full bg-[#52e5ab]/60 blur-[3px]"
                  style={{
                    animationDuration: sec(cycle),
                    animationDelay: sec(start + travel),
                  }}
                />
              )}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function IntegrationsHubSection({ reducedMotion }: { reducedMotion: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || reducedMotion) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.05, rootMargin: "120px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reducedMotion]);

  const isRevealed = reducedMotion || shown;

  return (
    <section id="integrations" aria-labelledby="integrations-title" className="scroll-mt-24 pb-24 sm:pb-36">
      <div id="channels" />
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-x-16">
          <h2
            id="integrations-title"
            className="max-w-[17ch] text-4xl font-medium tracking-[-0.03em] leading-[1.08] text-[#f2f4f3] sm:text-5xl"
          >
            Plugs into the tools you already use
          </h2>
          <p className="max-w-[440px] text-[17px] leading-relaxed text-pretty text-[#9da3a0] lg:pb-1.5">
            Velosig reads public signals where buyers talk and syncs qualified leads straight to your alerts, inbox, and CRM.
          </p>
        </div>

        <div ref={wrapRef} className="mt-14 sm:mt-20">
          <HubDiagram
            layout={DESKTOP_LAYOUT}
            shown={isRevealed}
            reducedMotion={reducedMotion}
            className="max-md:hidden"
          />
          <HubDiagram
            layout={MOBILE_LAYOUT}
            shown={isRevealed}
            reducedMotion={reducedMotion}
            className="mx-auto max-w-[400px] md:hidden"
          />
        </div>

        <div className="mt-14 flex justify-center sm:mt-20">
          <Link
            href="/integrations"
            className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-7 text-sm font-medium text-[#030605] transition-transform hover:bg-white/90 active:scale-[0.98]"
          >
            Browse integrations
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
