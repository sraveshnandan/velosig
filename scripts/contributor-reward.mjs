// Read-only maintainer tool. Account selection and activation stay in the console.
import { execFileSync } from "node:child_process";

export function rewardExpiry(existing, now = new Date()) {
  const expiry = existing ? new Date(existing) : now;
  if (!Number.isFinite(expiry.getTime()) || (existing && !/(Z|[+-]\d\d:\d\d)$/.test(existing))) {
    throw new Error("Use the full plan_trial_until timestamp with its timezone.");
  }
  const start = expiry > now ? expiry : now;
  const end = new Date(start);
  end.setUTCMonth(start.getUTCMonth() + 2, 0);
  end.setUTCDate(Math.min(start.getUTCDate(), end.getUTCDate()));
  return end.toISOString();
}

export function verifyMerge(pr) {
  if (!pr.mergedAt || pr.baseRefName !== "main" || !pr.author?.login) {
    throw new Error("Expected an identifiable author and a PR merged into main.");
  }
  return { url: pr.url, author: pr.author.login };
}

if (import.meta.main) {
  const [number, existing, ...extra] = process.argv.slice(2);
  if (!/^[1-9]\d*$/.test(number) || extra.length) {
    throw new Error("Usage: node scripts/contributor-reward.mjs PR_NUMBER [CURRENT_TRIAL_EXPIRY]");
  }
  const pr = JSON.parse(execFileSync("gh", [
    "pr", "view", number, "--repo", "sraveshnandan/velosig",
    "--json", "url,author,mergedAt,baseRefName",
  ], { encoding: "utf8" }));
  console.log({ ...verifyMerge(pr), plan_trial_until: rewardExpiry(existing) });
  console.log("Preview only. Verify the author, private claim record and account before applying.");
}
