import {
  BellRing,
  CalendarClock,
  GitBranch,
  MonitorSmartphone,
  Radar,
  Swords,
  type LucideIcon,
} from "lucide-react";

/**
 * The Pro-only capabilities from the "Plans & limits" table.
 * Keep this list in sync with `FEATURES` in `lib/feature-flags.ts`.
 */
export const PRO_FEATURE_KEYS = [
  "deepSearch",
  "agentReachSearch",
  "competitorTracking",
  "scheduledRuns",
  "pipelineSync",
  "alerts",
] as const;

export type ProFeatureKey = (typeof PRO_FEATURE_KEYS)[number];

export type ProFeatureMeta = {
  /** Short name used on badges and buttons. */
  label: string;
  icon: LucideIcon;
  /** Benefit-led headline for the upgrade dialog. */
  headline: string;
  description: string;
  perks: readonly string[];
  freeLimit: string;
  proLimit: string;
};

export const PRO_FEATURES: Record<ProFeatureKey, ProFeatureMeta> = {
  agentReachSearch: {
    label: "Agent-Reach search",
    icon: Radar,
    headline: "Expand your lead radar across the public web",
    description:
      "Use an isolated, read-only Agent-Reach connector to broaden public evidence discovery across GitHub, Reddit, YouTube and more.",
    perks: [
      "Adds broader public-source coverage to every search",
      "Keeps source URLs and evidence attached to each lead",
      "No posting, messaging, following or automated login",
    ],
    freeLimit: "Native Velosig sources only",
    proLimit: "Native sources + Agent-Reach discovery",
  },
  deepSearch: {
    label: "Deep search",
    icon: MonitorSmartphone,
    headline: "Search where ordinary crawlers can't go",
    description:
      "Deep search drives your Cloud Computer through Reddit, X and LinkedIn using your signed-in accounts, opening posts and reading replies a public crawler never sees.",
    perks: [
      "Reads comments, replies and profiles behind JavaScript-heavy pages",
      "Runs from your own signed-in social accounts",
      "Up to 100 qualified leads per search",
    ],
    freeLimit: "Quick public-web search only",
    proLimit: "Quick + Cloud Computer deep search",
  },
  competitorTracking: {
    label: "Competitor tracking",
    icon: Swords,
    headline: "Turn competitor attention into your pipeline",
    description:
      "Watch competitor posts and find the people already asking pricing or alternative questions underneath them — warm buyers who are one step from switching.",
    perks: [
      "Track LinkedIn, X and Reddit competitor posts",
      "Surface every commenter or engager as a scored lead",
      "Run a deep scan on demand when a thread heats up",
    ],
    freeLimit: "Not included",
    proLimit: "Unlimited competitor monitors",
  },
  scheduledRuns: {
    label: "Schedules",
    icon: CalendarClock,
    headline: "Put your radar on autopilot",
    description:
      "Schedule your agent to run while you sleep. Fresh, intent-qualified leads are waiting every morning instead of you remembering to click.",
    perks: [
      "Daily, weekly or custom recurring runs",
      "Up to 10 automatic searches a day",
      "New leads land in your workspace automatically",
    ],
    freeLimit: "Manual searches only",
    proLimit: "Up to 5 active schedules",
  },
  pipelineSync: {
    label: "Pipelines",
    icon: GitBranch,
    headline: "Move leads without moving data",
    description:
      "Push qualified buyers into Smartlead, Instantly or HubSpot, trigger follow-up sequences and keep every reply in sync — no CSV juggling.",
    perks: [
      "1-click sync to Smartlead, Instantly and HubSpot",
      "Trigger sequences when a lead scores 80+",
      "Inbound reply tracking with automatic follow-up",
    ],
    freeLimit: "CSV / JSON export only",
    proLimit: "Automated pipeline sync",
  },
  alerts: {
    label: "Alerts",
    icon: BellRing,
    headline: "Be first in the thread",
    description:
      "Get a ping the second a high-intent buyer appears. Route score-80+ leads into Slack, Discord or Telegram so your team can reply while the conversation is still live.",
    perks: [
      "Instant webhook alerts for score ≥ 80 leads",
      "Slack, Discord and Telegram channels",
      "Test webhooks before you go live",
    ],
    freeLimit: "In-app lead list only",
    proLimit: "Real-time channel alerts",
  },
};
