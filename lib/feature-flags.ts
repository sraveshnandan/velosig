import type { User } from "@/lib/plans";

/**
 * Feature access table defining what each plan/trial tier can access.
 * Temporary grants (including contributor rewards) get Pro access until expiry.
 */
export const FEATURES = {
  // Core search features
  dailySearches: { free: 2, pro: 10, trial: 10 },
  leadsPerSearch: { free: 5, pro: null, trial: null }, // null = unlimited (capped at 100)

  // Pro-only features
  deepSearch: { free: false, pro: true, trial: true },          // Cloud Computer
  agentReachSearch: { free: false, pro: true, trial: true },    // Isolated Agent-Reach public-source search
  competitorTracking: { free: false, pro: true, trial: true },
  scheduledRuns: { free: false, pro: 5, trial: 5 },            // max active schedules
  pipelineSync: { free: false, pro: true, trial: true },
  alerts: { free: false, pro: true, trial: true },             // Slack/Discord/Telegram

  // Navigation features (always free)
  dashboard: { free: true, pro: true, trial: true },
  assistant: { free: true, pro: true, trial: true },
  leads: { free: true, pro: true, trial: true },
  marketplace: { free: false, pro: true, trial: true },
  billing: { free: true, pro: true, trial: true },
  connectSocials: { free: true, pro: true, trial: true },
  admin: { free: true, pro: true, trial: true },

  // Business limits
  maxBusinesses: { free: 3, pro: null, trial: null }, // null = unlimited
} as const;

export type FeatureKey = keyof typeof FEATURES;
export type PlanTier = "free" | "pro" | "trial";

/**
 * Get the effective plan tier for a user, accounting for trial status.
 * Returns "trial" if user has an active Pro trial, otherwise their actual plan.
 */
export function getEffectivePlan(user: Pick<User, "plan" | "planTrialUntil">, now = new Date()): PlanTier {
  if (user.planTrialUntil && new Date(user.planTrialUntil) > now) {
    return "trial";
  }
  return user.plan; // "free" | "pro"
}

/**
 * Check if a user's Pro trial is currently active.
 */
export function isTrialActive(user: Pick<User, "planTrialUntil">): boolean {
  if (!user.planTrialUntil) return false;
  return new Date(user.planTrialUntil) > new Date();
}

/**
 * Get days remaining in trial (rounded up), or 0 if not in trial.
 */
export function getTrialDaysRemaining(user: Pick<User, "planTrialUntil">): number {
  if (!user.planTrialUntil) return 0;
  const now = new Date();
  const trialEnd = new Date(user.planTrialUntil);
  if (trialEnd <= now) return 0;
  const diffMs = trialEnd.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Check if a feature is enabled for a given plan tier.
 */
export function isFeatureEnabled(feature: FeatureKey, tier: PlanTier): boolean {
  const config = FEATURES[feature];
  const value = config[tier];
  if (typeof value === "boolean") return value;
  if (value === null) return true; // unlimited
  return value > 0;
}

/**
 * Check whether a user can use a feature, honoring an active Pro trial.
 * Use this on the server wherever a route, action or tool writes Pro-only data.
 */
export function canUseFeature(
  user: Pick<User, "plan" | "planTrialUntil">,
  feature: FeatureKey
): boolean {
  return isFeatureEnabled(feature, getEffectivePlan(user));
}

/**
 * Get the numeric limit for a feature (returns Infinity for unlimited).
 */
export function getFeatureLimit(feature: FeatureKey, tier: PlanTier): number {
  const config = FEATURES[feature];
  const value = config[tier];
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value === null) return Infinity;
  return value;
}

/**
 * Check if user can create a new business based on their plan and current count.
 */
export function canCreateBusiness(tier: PlanTier, currentCount: number): boolean {
  const limit = getFeatureLimit("maxBusinesses", tier);
  return currentCount < limit;
}

/**
 * Get the maximum number of businesses for a tier.
 */
export function getMaxBusinesses(tier: PlanTier): number | "unlimited" {
  const limit = getFeatureLimit("maxBusinesses", tier);
  return limit === Infinity ? "unlimited" : limit;
}

/**
 * Get human-readable trial status string for UI.
 */
export function getTrialStatusString(user: Pick<User, "plan" | "planTrialUntil">): string | null {
  if (user.plan === "pro") return null; // Already Pro
  const days = getTrialDaysRemaining(user);
  if (days <= 0) return null;
  return `Pro (trial: ${days}d left)`;
}

/**
 * Get all feature limits for a tier (for settings page display).
 */
export function getAllFeatureLimits(tier: PlanTier): Record<FeatureKey, number | boolean | "unlimited"> {
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(FEATURES) as FeatureKey[]) {
    const limit = getFeatureLimit(key, tier);
    result[key] = limit === Infinity ? "unlimited" : limit;
  }
  return result as Record<FeatureKey, number | boolean | "unlimited">;
}
