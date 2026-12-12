# Proposal

## Why

Words arrive only when the learner presses a button. Like base-hono-goldping's price scheduler, a Google Apps Script can call the Worker on a schedule so a word arrives several times a day.

## What Changes

- `gas/Code.gs`: daily triggers at 7, 11, 14, 17 and 21 h (Asia/Ho_Chi_Minh) run `sendWord`, which calls `POST /words/send` with `Authorization: Bearer <API_KEY>`; `installTriggers`, `removeTriggers`, `checkSetup` (calls `/health` and `/health/supabase`, sends nothing). `API_KEY` and `WORKER_URL` are stamped by the GitHub push from the repository secret `API_KEY` and the repository variable (or secret) `WORKER_URL`; there is no default value, no Script Property and nothing committed in the file, and the push fails when either is empty. A failure is logged with status and code and thrown, so Apps Script emails the owner.
- `gas/appsscript.json`, `gas/.claspignore`, `gas/README.md`; `gas/.clasp.json` is gitignored.
- `.github/workflows/gas.yml` (copied from goldping): pushes `gas/` with clasp 3.4.1 when started on main, stamps `package.json`'s version into `Code.gs`, keeps `CLASPRC_JSON` owner-only and removes it, reports to Telegram through buzz's `notify.yml`.
- `pnpm gas:push` (`scripts/push-gas.sh`) and `pnpm manage gas`.

## Capabilities

### New Capabilities

- `gas-scheduler`: the Apps Script scheduler and its push workflow.

### Modified Capabilities

None.

## Impact

`gas/`, `.github/workflows/gas.yml`, `scripts/push-gas.sh`, `scripts/manage.sh`, `package.json`, `.gitignore`, `test/workflow/gas.spec.ts`, `test/scripts/manage.spec.ts`, docs. New repository secrets for the push: `CLASPRC_JSON`, `GAS_SCRIPT_ID` (variable), optional `NOTIFY_API_KEY`.
