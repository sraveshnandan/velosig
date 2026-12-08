#!/usr/bin/env node
/**
 * Verifies that every external package imported in app code is declared in
 * package.json and that no competing lockfile (package-lock.json) exists.
 */
import fs from "node:fs";
import path from "node:path";
import { builtinModules } from "node:module";

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const declared = new Set([
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.devDependencies ?? {}),
]);
const builtins = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
]);

const errors = [];

if (fs.existsSync(path.join(root, "package-lock.json"))) {
  errors.push(
    "Found package-lock.json alongside pnpm-lock.yaml. Remove package-lock.json and use pnpm so local installs match Vercel."
  );
}

const dirs = ["app", "components", "db", "hooks", "lib"];
const importRe =
  /(?:^|\n)\s*(?:import|export)\s+(?:[^"']*?\s+from\s+)?["']([^"']+)["']|require\(\s*["']([^"']+)["']\s*\)/g;

function walk(dir) {
  const full = path.join(root, dir);
  if (!fs.existsSync(full)) return;
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(rel);
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      const text = fs.readFileSync(path.join(root, rel), "utf8");
      importRe.lastIndex = 0;
      let match;
      while ((match = importRe.exec(text))) {
        const spec = match[1] || match[2];
        if (!spec || spec.startsWith(".") || spec.startsWith("@/")) continue;
        if (builtins.has(spec)) continue;
        const pkgName = spec.startsWith("@")
          ? spec.split("/").slice(0, 2).join("/")
          : spec.split("/")[0];
        if (!declared.has(pkgName)) {
          const line = text.slice(0, match.index).split("\n").length;
          errors.push(`${rel}:${line} imports undeclared package "${pkgName}"`);
        }
      }
    }
  }
}

dirs.forEach(walk);

if (errors.length > 0) {
  console.error("Dependency check failed:\n" + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}

console.log("Dependency check passed: all imports declared in package.json.");
