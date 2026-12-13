#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const failures = [];
const allowedEnvFiles = new Set([".env.example", ".env.selfhost.example"]);
const secretPatterns = [
  /AIza[0-9A-Za-z_-]{20,}/,
  /(?:^|[^A-Za-z0-9])(?:sk|rk)-[A-Za-z0-9]{20,}/,
  /gh[pousr]_[A-Za-z0-9_]{20,}/,
  /xox[baprs]-[A-Za-z0-9-]{15,}/,
  /-----BEGIN (?:RSA|OPENSSH|EC|DSA|PGP|PRIVATE) KEY-----/,
];

for (const file of tracked) {
  if (file === ".env" || (file.startsWith(".env.") && !allowedEnvFiles.has(file))) {
    failures.push(`${file} is tracked. Keep credentials in an ignored environment file.`);
  }
  if (/\.(png|jpg|jpeg|gif|ico|woff2?|ttf|zip|pdf)$/i.test(file)) continue;
  let source;
  try {
    source = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  if (secretPatterns.some((pattern) => pattern.test(source))) {
    failures.push(`${file} contains a recognizable credential or private-key pattern.`);
  }
}

if (failures.length) {
  console.error("Security check failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Credential scan passed for ${tracked.length} tracked files.`);
const audit = spawnSync("pnpm", ["audit", "--prod", "--audit-level=high"], { stdio: "inherit" });
if (audit.status !== 0) {
  console.error("Production dependency audit failed at high severity. Review advisories before pushing.");
  process.exit(audit.status ?? 1);
}
console.log("Production dependency audit passed at high severity.");
