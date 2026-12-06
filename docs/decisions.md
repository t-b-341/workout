# Decisions

Append new rows; don't edit old ones.

| date | decision | why |
|------|----------|-----|
| 2026-12-05 | Pin Node to 22 (`.nvmrc`) | Node 26's built-in `localStorage` broke tests |
| 2026-12-05 | `npm run check` (lint + typecheck + unit tests) is the done test | One command defines "done" for every task |

## Automation readiness

Track how often a step runs and how often its output needed hand edits. A step that keeps running with no edits is ready to automate.

| step | runs | edits needed |
|------|------|--------------|
