# Decisions

Append new rows; don't edit old ones.

| date | decision | why |
|------|----------|-----|
| 2026-12-05 | Pin Node to 22 (`.nvmrc`) | Node 26's built-in `localStorage` broke tests |
| 2026-12-05 | `npm run check` (lint + typecheck + unit tests) is the done test | One command defines "done" for every task |
| 2026-12-06 | Take ESLint 10 despite eslint-config-next's plugins only declaring `eslint` ^9; pin `settings.react.version` | All rules still fire and checks pass; pin avoids eslint-plugin-react's crash on ESLint 10's removed `context.getFilename()` (task 002) |

## Automation readiness

Track how often a step runs and how often its output needed hand edits. A step that keeps running with no edits is ready to automate.

| step | runs | edits needed |
|------|------|--------------|
