"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import {
  Bell,
  Code2,
  Database,
  Globe,
  Mail,
  MessageSquare,
  Radar,
  Send,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import GradientWaves, { type GradientWavesProps } from "@/components/GradientWaves";
import LogoLoop, { type LogoItem } from "@/components/LogoLoop";
import SpotlightCard, { type SpotlightCardProps } from "@/components/SpotlightCard";
import {
  HubSpotLogo,
  InstantlyLogo,
  ResendLogo,
  SendGridLogo,
  SmartleadLogo,
} from "@/components/app/company-logos";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

function useIsDarkTheme() {
  const { resolvedTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  return mounted ? resolvedTheme === "dark" : true;
}

export function VelosigSpotlightCard({
  className,
  spotlightColor,
  borderGlow = 0.6,
  ...props
}: SpotlightCardProps) {
  const isDark = useIsDarkTheme();
  return (
    <SpotlightCard
      theme={isDark ? "dark" : "light"}
      spotlightColor={spotlightColor ?? (isDark ? "rgba(52, 211, 153, 0.22)" : "rgba(22, 163, 74, 0.14)")}
      borderGlow={borderGlow}
      className={cn(
        "!rounded-[24px] !border-border/80 !bg-card/85 backdrop-blur-md",
        className
      )}
      {...props}
    />
  );
}

export function VelosigHeroWaves({ className, ...props }: GradientWavesProps) {
  const isDark = useIsDarkTheme();
  return (
    <GradientWaves
      lightMode={!isDark}
      backgroundColor={isDark ? "#070b09" : "#f6fbf8"}
      horizonColor={isDark ? "#0d2117" : "#dcfce7"}
      waveColor={isDark ? "#10b981" : "#34d399"}
      crestColor={isDark ? "#4ade80" : "#16a34a"}
      amplitude={2.2}
      swell={34}
      speed={0.28}
      lightAngle={165}
      opacity={isDark ? 0.55 : 0.35}
      quality="medium"
      className={cn("pointer-events-none", className)}
      {...props}
    />
  );
}

function PillItem({
  icon,
  label,
}: {
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/80 px-3.5 py-1.5 text-xs font-medium text-foreground/90 shadow-xs backdrop-blur-sm">
      {icon}
      <span>{label}</span>
    </span>
  );
}

const INTEGRATION_LOGOS: LogoItem[] = [
  { node: <PillItem icon={<Radar className="size-3.5 text-primary" />} label="X / Twitter" />, title: "X / Twitter" },
  { node: <PillItem icon={<MessageSquare className="size-3.5 text-primary" />} label="Reddit" />, title: "Reddit" },
  { node: <PillItem icon={<Terminal className="size-3.5 text-primary" />} label="Hacker News" />, title: "Hacker News" },
  { node: <PillItem icon={<Code2 className="size-3.5 text-primary" />} label="GitHub" />, title: "GitHub" },
  { node: <PillItem icon={<Globe className="size-3.5 text-primary" />} label="Bluesky" />, title: "Bluesky" },
  { node: <PillItem icon={<Bell className="size-3.5 text-primary" />} label="Slack Alerts" />, title: "Slack" },
  { node: <PillItem icon={<Send className="size-3.5 text-primary" />} label="Telegram" />, title: "Telegram" },
  { node: <PillItem icon={<Sparkles className="size-3.5 text-primary" />} label="Discord" />, title: "Discord" },
  { node: <PillItem icon={<ResendLogo className="size-3.5" />} label="Resend" />, title: "Resend" },
  { node: <PillItem icon={<SendGridLogo className="size-3.5" />} label="SendGrid" />, title: "SendGrid" },
  { node: <PillItem icon={<SmartleadLogo className="size-3.5" />} label="Smartlead" />, title: "Smartlead" },
  { node: <PillItem icon={<InstantlyLogo className="size-3.5" />} label="Instantly" />, title: "Instantly" },
  { node: <PillItem icon={<HubSpotLogo className="size-3.5" />} label="HubSpot" />, title: "HubSpot" },
  { node: <PillItem icon={<Mail className="size-3.5 text-primary" />} label="BYOK AI" />, title: "BYOK AI" },
  { node: <PillItem icon={<Database className="size-3.5 text-primary" />} label="CSV / JSON" />, title: "CSV / JSON" },
  { node: <PillItem icon={<Zap className="size-3.5 text-primary" />} label="Webhooks" />, title: "Webhooks" },
];

export function VelosigLogoStrip() {
  return (
    <div className="relative overflow-hidden py-2">
      <LogoLoop
        logos={INTEGRATION_LOGOS}
        speed={45}
        direction="left"
        gap={14}
        logoHeight={34}
        pauseOnHover
        scaleOnHover
        fadeOut
        ariaLabel="Velosig supported signal sources and CRM integrations"
      />
    </div>
  );
}
