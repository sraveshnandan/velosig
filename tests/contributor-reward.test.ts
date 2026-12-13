import { describe, expect, it, vi } from "vitest";
import { rewardExpiry, verifyMerge } from "../scripts/contributor-reward.mjs";
import { getPlan, leadCapFor, PLANS } from "@/lib/plans";

vi.mock("server-only", () => ({}));

describe("contributor rewards", () => {
  const now = new Date("2028-01-31T15:00:00Z");
  const pr = { mergedAt: now.toISOString(), baseRefName: "main", author: { login: "contributor" }, url: "example" };

  it("checks the target branch, merge and author", () => {
    expect(verifyMerge(pr).author).toBe("contributor");
    expect(() => verifyMerge({ ...pr, mergedAt: null })).toThrow();
    expect(() => verifyMerge({ ...pr, baseRefName: "staging" })).toThrow();
    expect(() => verifyMerge({ ...pr, author: null })).toThrow();
  });

  it("starts today or extends existing access, clamping to the last UTC day", () => {
    expect(rewardExpiry(undefined, now)).toBe("2028-02-29T15:00:00.000Z");
    expect(rewardExpiry("2027-12-01T00:00:00Z", now)).toBe("2028-02-29T15:00:00.000Z");
    expect(rewardExpiry("2028-12-31T00:00:00Z", now)).toBe("2029-01-31T00:00:00.000Z");
    expect(() => rewardExpiry("bad", now)).toThrow();
  });

  it("uses Pro quotas until the exact cutoff and preserves paid plans", () => {
    const planTrialUntil = new Date(rewardExpiry(undefined, now));
    const user = { plan: "free", planTrialUntil } as const;
    const plan = getPlan(user, now);
    expect(PLANS[plan].runsPerDay).toBe(10);
    expect(leadCapFor(plan)).toBeNull();
    expect(getPlan(user, planTrialUntil)).toBe("free");
    expect(getPlan({ ...user, plan: "pro" }, planTrialUntil)).toBe("pro");
  });
});
