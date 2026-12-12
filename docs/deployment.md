# Deployment

## Bindings

Declared in `cloudflare.config.ts` under `worker.env`. Local values go in `.env` as `NAME=value` (copy `.env.example`).

| Name | Kind | Notes |
|---|---|---|
| `STATE` | `bindings.kv()` | per-chat bot state. Locally it is a local namespace; for production the `cf` CLI provisions/asks for the namespace on deploy (do not create resources by hand unless asked) |
| `TELEGRAM_BOT_TOKEN` | `bindings.secret()` | from @BotFather |
| `TELEGRAM_CHAT_ID` | `bindings.secret()` | the only chat served (your user id from @userinfobot, or a group id): the whitelist for incoming updates and the key of the bot state. It is not sent to buzz, so buzz's own `TELEGRAM_CHAT_ID` must be this same chat |
| `TELEGRAM_WEBHOOK_SECRET` | `bindings.secret()` | 1-256 chars of `A-Za-z0-9_-`; Telegram echoes it in `X-Telegram-Bot-Api-Secret-Token`. `pnpm generate:key` makes a suitable one |
| `NOTIFY_API_KEY` | `bindings.secret()` | base-hono-buzz's `NOTIFY_API_KEY`: every message is sent through buzz's `POST /notify/telegram/me` (to buzz's owner chat), so without it nothing is sent (503 `NOT_CONFIGURED`, logged). Buzz must be deployed with that route and its `TELEGRAM_CHAT_ID` set to the same chat as this Worker's |
| `BUZZ_URL` | `bindings.text('https://buzz.tranquthien.workers.dev')` | the buzz notifier; not a secret. Change it in `cloudflare.config.ts` (`.env` sets only the local value). Calling another Worker on the same `workers.dev` zone needs the compatibility flag `global_fetch_strictly_public`, which `cloudflare.config.ts` sets |
| `SUPABASE_URL` | `bindings.secret()` | project URL, `https://<ref>.supabase.co`; the REST URL `https://<ref>.supabase.co/rest/v1` (as the GAS project stored it) works too |
| `SUPABASE_API_KEY` | `bindings.secret()` | the project's anon key (the RPC functions and the public image bucket are readable with it) |
| `GEMINI_API_KEY` | `bindings.secret()` | free key from Google AI Studio (https://aistudio.google.com/apikey) for the AI example on each word card; `disabled` turns it off (a required binding, so set it either way) |
| `GEMINI_MODEL` | `bindings.text('gemini-3.5-flash-lite')` | the fallback Gemini model; not a secret. The model is chosen automatically (the newest stable Flash-Lite, then Flash, from Gemini's model list, saved in `STATE`; see [architecture.md](architecture.md#ai-examples)); this one is tried last, and alone when the list cannot be read. Change the default in `cloudflare.config.ts`, or override it locally in `.env` |
| `API_KEY` | `bindings.secret()` | bearer key for `/telegram/webhook/set`, `/info`, `/words/next`, `/words/send`, `/words/example`, `/lessons`, `/lessons/{lessonId}/words`, `/health/supabase` and `/health/gemini`; 32+ random characters (`pnpm generate:key`) |
| `SWAGGER_ENABLED` | `bindings.secret()` | `true` turns on `/docs` and `/docs-json`; anything else keeps them 404 |
| `SWAGGER_USER`, `SWAGGER_PASSWORD` | `bindings.secret()` | Basic auth for the docs on any non-local host. Required bindings, so set them (any value) even while the docs are off |

`CLOUDFLARE_API_TOKEN` (Edit Cloudflare Workers) and `CLOUDFLARE_ACCOUNT_ID` are deploy credentials for the `cf` CLI, not bindings: they go in `.env` for a local `pnpm run deploy` and in the GitHub repository secrets for the workflow below. Never add them to `cloudflare.config.ts`. The same goes for `GAS_SCRIPT_ID` and `CLASPRC_JSON` (the Apps Script push credentials, see [gas/README.md](../gas/README.md)): they are in `.env` for reference only, are set in GitHub as the repository variable and secret of the same names, and `.env` is never passed to `cf deploy` as a secrets file.

> **Migrating from the GAS project:** `AppConstants` there hard-coded the Supabase key, the Telegram bot token and the chat id in source. They now live only in bindings. If that repository was ever shared or pushed, treat the bot token as exposed and rotate it with @BotFather (`/revoke`) before using it here.

## First deploy

1. A Worker that does not exist yet cannot have secrets set in advance, so the first deploy must carry them: `set -a; . ./.env; set +a; pnpm exec cf deploy --secrets-file .github/deploy.secrets.env` (that file lists only the 11 Worker secrets as references to the exported `.env` values). **Never pass `.env` itself as the secrets file**: it also holds `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and every key in the file is uploaded into the Worker. Or let the GitHub workflow below do it. Later, one secret can be changed with `pnpm exec cf cli search "secret"`.
2. `pnpm typecheck && pnpm test && pnpm build`, then the deploy command above (a plain `pnpm run deploy` works once the Worker exists).
3. Point Telegram at the Worker (once per URL, and after changing `TELEGRAM_WEBHOOK_SECRET`): `pnpm webhook` (or `pnpm manage webhook`; `pnpm webhook --info` only shows what Telegram has on file). It reads `API_KEY` from `.env`, never prints it, and uses `WORKER_URL` from `.env` or the first argument for the Worker URL. By hand:
   ```bash
   curl -X POST https://<worker-url>/telegram/webhook/set -H "Authorization: Bearer $API_KEY"
   curl https://<worker-url>/telegram/webhook/info -H "Authorization: Bearer $API_KEY"   # pendingUpdateCount, lastErrorMessage
   ```
4. Check that the Worker can read Supabase:
   ```bash
   curl https://<worker-url>/health/supabase -H "Authorization: Bearer $API_KEY"
   ```
   200 `status: "connected"` with a sample lesson and word means it works. 503 `SUPABASE_ERROR` with `status: "error"` says why in `reason` and what to check in `hint`: `unauthorized` (wrong `SUPABASE_API_KEY`), `not_found` (wrong `SUPABASE_URL`, or a missing database function: `upstreamCode` `PGRST202`), `not_configured`, `timeout`, `unreachable`, `invalid_response` or `http_error`.
5. Check that the Worker can reach Gemini (skip it when `GEMINI_API_KEY` is `disabled`):
   ```bash
   curl https://<worker-url>/health/gemini -H "Authorization: Bearer $API_KEY"
   ```
   200 `status: "connected"` with the model (the one examples try first) and its fallback `candidates` means the key works and Gemini offers that model (nothing is generated, so it spends no generation quota). 503 `GEMINI_ERROR` says why in `reason` and `hint`: `unauthorized` (wrong `GEMINI_API_KEY`: `upstreamCode` `API_KEY_INVALID`), `model_not_found` (no listed model and a wrong `GEMINI_MODEL`), `rate_limited`, `timeout`, `unreachable`, `invalid_response` or `http_error`; 503 `NOT_CONFIGURED` means the key is empty or `disabled`.
6. Send `/all_lessons` to the bot.

## Deploy with GitHub Actions

`.github/workflows/deploy.yml` deploys when a version tag `vX.Y.Z` is pushed (or by hand from the Actions tab, on main). Three jobs:

1. `verify`: checks the tagged commit is on main, installs with `pnpm install --frozen-lockfile`, runs `pnpm typecheck`, `pnpm test` and `pnpm build`, and uploads `.cloudflare/output` as an artifact.
2. `deploy` (environment `production`): downloads that build, checks the Cloudflare secrets, dry-runs `cf deploy --prebuilt --dry-run`, then `cf deploy --prebuilt --secrets-file .github/deploy.secrets.env`. What was tested is exactly what ships.
3. `notify`: reports the result to Telegram through base-hono-buzz's reusable `notify.yml` (`POST /notify/telegram/build` on buzz): success with `Deployed vX.Y.Z` and the live link, or the failed stage (`Typecheck, test and build` or `Deploy to Cloudflare`), or cancelled. It runs on every outcome except a manual run off main (nothing ran), and gets only `NOTIFY_API_KEY`, never the Cloudflare secrets. Without the repository secret `NOTIFY_API_KEY` (buzz's key) it is skipped quietly.

One-time setup: create a Cloudflare API token with **Edit Cloudflare Workers** (this account only), add the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and add one repository secret per Worker secret in the Bindings table, with the same name (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NOTIFY_API_KEY`, `TELEGRAM_WEBHOOK_SECRET`, `SUPABASE_URL`, `SUPABASE_API_KEY`, `GEMINI_API_KEY`, `API_KEY`, `SWAGGER_ENABLED`, `SWAGGER_USER`, `SWAGGER_PASSWORD`). The deploy step puts them in its environment and `.github/deploy.secrets.env` (references only, no values) tells `cf deploy` to upload them with the Worker, which is the only way to give a Worker that does not exist yet its secrets. The repository secrets are therefore the source of truth: every deploy overwrites a value changed only in the Cloudflare dashboard. The check step fails with the missing names before anything is deployed. The live link is this Worker's own `https://worddrip.<subdomain>.workers.dev` URL in `cf deploy`'s output (the Worker's name is `worddrip` in `cloudflare.config.ts`; the run summary, in the same style as the Apps Script push, lists the version, the Worker link, the Worker version ID and the commit, with a health-check hint; buzz's `BUZZ_URL` binding, which `cf` prints too, is ignored); the `deploy` job exposes it as its `url` output and shows it in the run summary, as a notice, on the repository's Deployments page and in the Telegram report. Optional: the repository variable `WORKER_URL` is the fallback when no URL is found in that output, and the repository secret `NOTIFY_API_KEY` turns on the Telegram report.

## Apps Script scheduler

`gas/` holds a Google Apps Script that sends the next word five times a day by calling `POST /words/send` (setup, schedule and failures in [gas/README.md](../gas/README.md)). Its `API_KEY` (the Worker's) and the deployed Worker's https URL are stamped into the pushed `Code.gs` on every push, from the repository secret `API_KEY` and the repository variable (or secret) `WORKER_URL` (e.g. `https://worddrip.tranquthien.workers.dev`; the same variable is the deploy link's fallback). Both are required: the push fails when either is empty, there is no default and no Script Property, and a copy of `Code.gs` that was not pushed by the workflow throws. The key is readable by anyone who can open the Apps Script project: keep it private.

`.github/workflows/gas.yml` ("Push Apps Script") pushes `gas/Code.gs` and `gas/appsscript.json` to that Apps Script project with clasp, only when started on `main`: `pnpm gas:push` (`scripts/push-gas.sh`, `gh workflow run`), `pnpm manage gas` or the Actions tab. It writes `package.json`'s version into `Code.gs` (`VERSION`) first. It needs the repository secret `CLASPRC_JSON` (the contents of `~/.clasprc.json` from `npx @google/clasp@3.4.1 login`; a Google refresh token, written owner-only, never printed, removed after the push) and `GAS_SCRIPT_ID` (a repository variable or secret, not an Environment one). Its last job reports the result to Telegram through base-hono-buzz's `notify.yml` with the repository secret `NOTIFY_API_KEY` (skipped quietly without it). `test/workflow/gas.spec.ts` checks it.

## Release

```bash
pnpm release              # checks, asks y/N, bumps package.json, commits, tags, pushes main and the tag
pnpm release minor        # patch | minor | major | x.y.z | current
pnpm release --dry-run    # rehearsal: runs the checks, changes nothing
```

`scripts/release.sh` works only from an up-to-date, clean `main`, refuses an existing tag or a version that does not go up, and pushes `main` and the tag in one atomic push. Only tags like `v1.2.3` deploy.
