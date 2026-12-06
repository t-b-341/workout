#!/usr/bin/env node
// PreToolUse hook: blocks Edit/Write on a Supabase migration that's already
// committed. Migrations are append-only — add a new numbered file instead.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { relative, sep } from "node:path";

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {
  process.exit(0);
}

const file = input.tool_input?.file_path;
if (!file) process.exit(0);

const rel = relative(root, file).split(sep).join("/");
if (!rel.startsWith("supabase/migrations/") || !rel.endsWith(".sql")) process.exit(0);

try {
  execSync(`git cat-file -e HEAD:${JSON.stringify(rel)}`, { cwd: root, stdio: "ignore" });
} catch {
  process.exit(0); // new, uncommitted migration: allowed
}

process.stderr.write(
  `guard: ${rel} is a committed migration. Migrations are append-only. ` +
    `Create the next numbered file in supabase/migrations/ instead.\n`
);
process.exit(2);
