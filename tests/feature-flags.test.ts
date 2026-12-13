import { describe, expect, it } from "vitest";
import {
  canCreateBusiness,
  getAllFeatureLimits,
  getEffectivePlan,
  getFeatureLimit,
  getMaxBusinesses,
  getTrialDaysRemaining,
  getTrialStatusString,
  isFeatureEnabled,
  isTrialActive,
} from "@/lib/feature-flags";
import type { User } from "@/lib/plans";

type TrialUser = Pick<User, "plan" | "planTrialUntil">;

function user(plan: "free" | "pro", planTrialUntil: string | null): TrialUser {
  return { plan, planTrialUntil } as unknown as TrialUser;
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

describe("getEffectivePlan", () => {
  it("returns the base plan when no trial", () => {
    expect(getEffectivePlan(user("free", null))).toBe("free");
    expect(getEffectivePlan(user("pro", null))).toBe("pro");
  });

  it("returns trial while trial is active", () => {
    expect(getEffectivePlan(user("free", daysFromNow(3)))).toBe("trial");
  });

  it("falls back to base plan after trial expires", () => {
    expect(getEffectivePlan(user("free", daysFromNow(-1)))).toBe("free");
  });
});

describe("trial helpers", () => {
  it("isTrialActive reflects expiry", () => {
    expect(isTrialActive(user("free", daysFromNow(1)))).toBe(true);
    expect(isTrialActive(user("free", daysFromNow(-1)))).toBe(false);
    expect(isTrialActive(user("free", null))).toBe(false);
  });

  it("getTrialDaysRemaining rounds up and clamps at 0", () => {
    expect(getTrialDaysRemaining(user("free", daysFromNow(6.5)))).toBe(7);
    expect(getTrialDaysRemaining(user("free", daysFromNow(-2)))).toBe(0);
    expect(getTrialDaysRemaining(user("free", null))).toBe(0);
  });

  it("getTrialStatusString is null for pro users and expired trials", () => {
    expect(getTrialStatusString(user("pro", daysFromNow(2)))).toBeNull();
    expect(getTrialStatusString(user("free", daysFromNow(-1)))).toBeNull();
    expect(getTrialStatusString(user("free", daysFromNow(2)))).toMatch(/trial: \d+d left/);
  });
});

describe("feature gating", () => {
  it("free tier is blocked from pro-only features", () => {
    expect(isFeatureEnabled("deepSearch", "free")).toBe(false);
    expect(isFeatureEnabled("alerts", "free")).toBe(false);
    expect(isFeatureEnabled("dashboard", "free")).toBe(true);
  });

  it("pro and trial tiers unlock pro features", () => {
    expect(isFeatureEnabled("deepSearch", "pro")).toBe(true);
    expect(isFeatureEnabled("deepSearch", "trial")).toBe(true);
    expect(isFeatureEnabled("pipelineSync", "trial")).toBe(true);
  });

  it("getFeatureLimit returns Infinity for unlimited and 0 for disabled", () => {
    expect(getFeatureLimit("maxBusinesses", "pro")).toBe(Infinity);
    expect(getFeatureLimit("deepSearch", "free")).toBe(0);
    expect(getFeatureLimit("dailySearches", "free")).toBe(2);
  });

  it("maxBusinesses: free capped at 3, pro/trial unlimited", () => {
    expect(getMaxBusinesses("free")).toBe(3);
    expect(getMaxBusinesses("pro")).toBe("unlimited");
    expect(getMaxBusinesses("trial")).toBe("unlimited");
    expect(canCreateBusiness("free", 2)).toBe(true);
    expect(canCreateBusiness("free", 3)).toBe(false);
    expect(canCreateBusiness("pro", 99)).toBe(true);
  });

  it("getAllFeatureLimits maps Infinity to 'unlimited'", () => {
    const limits = getAllFeatureLimits("pro");
    expect(limits.maxBusinesses).toBe("unlimited");
    expect(limits.dailySearches).toBe(10);
    expect(getAllFeatureLimits("free").dailySearches).toBe(2);
  });
});
