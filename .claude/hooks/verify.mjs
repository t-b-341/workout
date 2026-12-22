#!/usr/bin/env node
// Stop hook: blocks Claude from ending a turn until typecheck, lint and unit
// tests pass. Skips the run when nothing changed since the last green run.
import { execSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const stateFile = join(root, ".claude", ".verify-state.json");

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {}

const git = (args) =>
  execSync(`git ${args}`, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });

// Fingerprint = HEAD + tracked diff + untracked files' contents.
function fingerprint() {
  const h = createHash("sha256");
  h.update(git("rev-parse HEAD"));
  h.update(git("diff HEAD"));
  const untracked = git("ls-files -o --exclude-standard -z").split("\0").filter(Boolean);
  for (const f of untracked.sort()) {
    h.update(f);
    try {
      h.update(readFileSync(join(root, f)));
    } catch {}
  }
  return h.digest("hex");
}

const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : {};
const save = (s) => writeFileSync(stateFile, JSON.stringify(s, null, 2));

const fp = fingerprint();
if (fp === state.green) process.exit(0); // already verified this exact state

// Claude was already sent back once and changed nothing: let it stop, don't burn usage.
if (input.stop_hook_active && fp === state.red) {
  process.stderr.write("verify: checks still failing and nothing changed; stopping.\n");
  process.exit(0);
}

const checks = ["typecheck", "lint", "test"];
for (const name of checks) {
  // Through a shell: on Windows npm is npm.cmd, which spawnSync can't start directly.
  const r = spawnSync(`npm run -s ${name}`, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20, shell: true });
  if (r.status !== 0) {
    save({ ...state, red: fp });
    const out = `${r.error ?? ""}${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(-40).join("\n");
    process.stderr.write(
      `verify: \`npm run ${name}\` failed. Fix it before finishing. Last output:\n${out}\n`
    );
    process.exit(2);
  }
}

save({ green: fp });
process.exit(0);
