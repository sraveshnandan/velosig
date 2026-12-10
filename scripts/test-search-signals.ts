/**
 * Search Signal Test Suite — typed event detection + deterministic pre-scoring.
 *
 * Covers the "release" case that motivated the work: a keyword match ("release")
 * used to be just a string, while Apollo and Arrow/GTM-os treat it as a dated
 * event about a company. This suite proves Scout now classifies it as one.
 *
 * Run with: node --experimental-strip-types scripts/test-search-signals.ts
 */

export {};

// Imported at runtime: Node strips the types itself, and a static ".ts" import path
// would need allowImportingTsExtensions in tsconfig (which the app build owns).
const { ageInDays, describeSignal, detectSignal, scoreCandidate, signalTag } = (await import(
  ["..", "lib", "ai", "signals.ts"].join("/")
)) as typeof import("../lib/ai/signals");
let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

function daysAgo(n: number) {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}

console.log("\n=== Search Signals: typed event detection + scoring ===\n");

/* ---------- detection ---------- */
console.log("-- signal detection --");

const release = detectSignal("We just released our v2 API", "Shipped the new API today. Here is what changed.");
assert(release.type === "release", `"We just released our v2 API" is a release event (got ${release.type})`);
assert(release.evidence.length > 0, "release detection keeps evidence terms");

const launch = detectSignal("Announcing general availability", "Today we are launching v3 for every customer.");
assert(launch.type === "release", `"general availability" / "launching" is a release event (got ${launch.type})`);

const pain = detectSignal("Looking for a tool to automate release notes", "Our changelog takes 2 days every sprint.");
assert(pain.type === "pain_public", `"looking for" outranks the release wording (got ${pain.type})`);

const complaint = detectSignal("Our CRM is terrible", "Absolutely useless tool, we want a refund.");
assert(complaint.type === "complaint", "a negative review of a vendor is a complaint (got ${complaint.type})");

const funding = detectSignal("We raised our Series B", "A $30M round led by ...");
assert(funding.type === "funding", "a funding round is a funding event (got ${funding.type})");

const execHire = detectSignal("Sarah Chen joins as VP Sales", "She previously led sales at ...");
assert(execHire.type === "exec_hire", "a new executive is an exec_hire event (got ${execHire.type})");

const jobBurst = detectSignal("We're hiring 5 SDRs and 3 AEs", "Come join our revenue team.");
assert(jobBurst.type === "job_burst", "an SDR hiring push is a job_burst event (got ${jobBurst.type})");

const toolChange = detectSignal("Migrating from HubSpot to Attio", "Looking for a replacement for our CRM.");
assert(toolChange.type === "tool_change", "moving off a tool is a tool_change event (got ${toolChange.type})");

const generic = detectSignal("Thoughts on database indexes", "A short note about B-trees.");
assert(generic.type === "generic", "unrelated posts stay generic (got ${generic.type})");

/* ---------- scoring ---------- */
console.log("\n-- scoring --");

const releasePost = scoreCandidate({
  platform: "reddit",
  title: "We just released our v2 API",
  text: "Shipped today — feedback welcome.",
  postedAt: daysAgo(1),
  engagement: 30,
  commentCount: 6,
});
const genericPost = scoreCandidate({
  platform: "reddit",
  title: "Thoughts on database indexes",
  text: "A short note about B-trees.",
  postedAt: daysAgo(1),
});
assert(releasePost.score > genericPost.score, "a dated release outranks a generic post of the same age");
assert(releasePost.recencyPoints >= 18, "a 1-day-old post gets the top recency band");
assert(genericPost.recencyPoints === releasePost.recencyPoints, "the generic post gets the same recency band (fair comparison)");
assert(releasePost.signalPoints > 0 && genericPost.signalPoints === 0, "signal points come from the event type");
assert(releasePost.engagementPoints >= 12, "engagement adds points");
assert(releasePost.score <= 100, "the score stays inside 0..100");

const oldPost = scoreCandidate({ platform: "web", title: "We released v1", text: "Old news.", postedAt: daysAgo(60) });
assert(oldPost.recencyPoints === 0, "a 60-day-old post gets no recency points");

const undated = scoreCandidate({ platform: "web", title: "We released v1", text: "No date anywhere." });
assert(undated.recencyPoints === 2, "an undated post is weak but not discarded");
assert(ageInDays(undefined) === null, "ageInDays returns null without a date");

const jobSeeker = scoreCandidate({
  platform: "reddit",
  title: "Looking for a job in sales",
  text: "I am available immediately, here is my resume.",
  postedAt: daysAgo(2),
});
assert(jobSeeker.penalty >= 20, "a job seeker is penalised");

const capped = scoreCandidate({
  platform: "hackernews",
  title: "We just released our v2 API — shipped today",
  text: "Shipped the new API. We are hiring 5 SDRs too.",
  postedAt: daysAgo(0),
  engagement: 5000,
  commentCount: 900,
});
assert(capped.score <= 100, "an extreme post never exceeds 100");
assert(capped.score > releasePost.score, "a louder post of the same event outranks the quieter one");

/* ---------- explainability ---------- */
console.log("\n-- explainability --");

assert(signalTag(releasePost) === "signal:release", "the signal is stored as a tag");
assert(signalTag(genericPost) === null, "a generic post stores no signal tag");
assert(describeSignal(releasePost, daysAgo(1)).startsWith("release ·"), "the label reads like 'release · 1d ago'");
assert(describeSignal(genericPost, daysAgo(1)) === "", "a generic post has no label");

console.log(`\n=== ${passed} passed, ${failed} failed ===\n`);
if (failed) process.exit(1);
