# Base Hono Worddrip

A Telegram bot for learning the "1000 basic words" vocabulary, running on **Cloudflare Workers** with [Hono](https://hono.dev). It is the port of the Google Apps Script project `base_gas_typescript`, structured like `base-hono-buzz`.

## ✨ Features

- `/all_lessons` lists the lessons (10 per page, Previous / Next buttons); pick one to see its card, then **Start Learning** to get one word at a time (picture, phonetic, meaning, example with the word highlighted, plus a fresh beginner example on an everyday topic and its Vietnamese translation, written by Gemini) and **Next Word**. Shown words are remembered per lesson, so no word repeats; a finished lesson offers **Review again**.
- Lessons and words come from Supabase; each chat's position is kept in Workers KV.
- Only the chat in `TELEGRAM_CHAT_ID` is served; the webhook only accepts Telegram's secret-token header.
- Admin endpoints to set and check the Telegram webhook (replacing `?method=setWebhook` / `checkWebhook` of the GAS web app).
- Typed end to end (TypeScript, Zod), OpenAPI docs at `/docs` (off by default), Vitest tests, GitHub Actions deploy, `pnpm release`.

## 🚀 Quick start

```bash
pnpm install
cp .env.example .env     # fill in the values (see docs/deployment.md)
pnpm typecheck && pnpm test && pnpm build
pnpm start:dev           # cf dev (humans only)
```

Deploy and connect Telegram: see [docs/deployment.md](docs/deployment.md#first-deploy).

```bash
pnpm run deploy
curl -X POST https://<worker-url>/telegram/webhook/set -H "Authorization: Bearer $API_KEY"
```

## 🔑 Environment

| Name | Purpose |
|---|---|
| `TELEGRAM_BOT_TOKEN` | bot token from @BotFather |
| `TELEGRAM_CHAT_ID` | the one chat the bot answers (not sent to buzz) |
| `TELEGRAM_WEBHOOK_SECRET` | secret Telegram sends with every webhook call |
| `NOTIFY_API_KEY` | base-hono-buzz's key: every message is sent through buzz's `POST /notify/telegram/me` (buzz's own `TELEGRAM_CHAT_ID` must be the same chat) |
| `BUZZ_URL` | text binding, default `https://buzz.tranquthien.workers.dev`; override it in `.env` |
| `SUPABASE_URL`, `SUPABASE_API_KEY` | vocabulary store (URL and anon key) |
| `GEMINI_API_KEY` | free Google AI Studio key for the AI example on each word card; `disabled` turns it off |
| `GEMINI_MODEL` | text binding, default `gemini-3.5-flash-lite`: the fallback model (the newest free Flash-Lite/Flash model is chosen automatically and saved in KV); override it in `.env` |
| `API_KEY` | bearer key for the admin and words endpoints (`pnpm generate:key`) |
| `SWAGGER_ENABLED`, `SWAGGER_USER`, `SWAGGER_PASSWORD` | optional API docs behind Basic auth |

`CLOUDFLARE_API_TOKEN` (Edit Cloudflare Workers) and `CLOUDFLARE_ACCOUNT_ID` are deploy credentials for the `cf` CLI, read from `.env` on a local `pnpm run deploy` (GitHub repository secrets in CI). They are not Worker bindings. `WORKER_URL` (the deployed Worker's https origin, for `pnpm webhook`; also the repository variable the Apps Script push stamps into `Code.gs`) is not a binding either. `GAS_SCRIPT_ID` and `CLASPRC_JSON` (the contents of `~/.clasprc.json`, one line) are the Apps Script push credentials: they live in `.env` for reference and `pnpm manage env`, and the "Push Apps Script" workflow reads them as the repository variable `GAS_SCRIPT_ID` and secret `CLASPRC_JSON` (`gas/README.md`). The GitHub deploy workflow also needs a repository secret for each Worker secret above (same names): it uploads them with the Worker on every deploy (`docs/deployment.md`).

The KV namespace `STATE` is declared in `cloudflare.config.ts`.

## 🌐 Routes

| Method and path | Auth | Purpose |
|---|---|---|
| GET `/`, `/health` | public | liveness and version |
| GET `/favicon.svg`, `/favicon.ico` | public | the app icon (SVG) |
| GET `/health/supabase` | bearer `API_KEY` | checks the Supabase connection: 200 `status: "connected"`, or 503 with `status: "error"`, the `reason` and a `hint` |
| GET `/health/gemini` | bearer `API_KEY` | checks the Gemini key and model (no generation quota spent): 200 `status: "connected"`, or 503 `GEMINI_ERROR` with `status: "error"`, the `reason` and a `hint`; 503 `NOT_CONFIGURED` when Gemini is off |
| POST `/telegram/webhook` | `X-Telegram-Bot-Api-Secret-Token` | Telegram updates |
| POST `/telegram/webhook/set` | bearer `API_KEY` | register the webhook (body `{ "url"?: "https://..." }`, default this Worker) |
| GET `/telegram/webhook/info` | bearer `API_KEY` | webhook state and last error |
| POST `/words/next` | bearer `API_KEY` | next word of the chat's selected lesson (picture URL, AI example); saves progress like Next Word; at a lesson's end moves on to the next lesson, and after the last lesson starts again from lesson 1 |
| POST `/words/send` | bearer `API_KEY` | send the next word to the chat, like Next Word, moving on through the lessons and starting again after the last (used by the Apps Script scheduler) |
| GET `/lessons` | bearer `API_KEY` | all lessons (id, title, Vietnamese title, order, word count), read-only |
| GET `/lessons/{lessonId}/words` | bearer `API_KEY` | one page of a lesson's words (`?page=1&pageSize=10`, max 20), read-only |
| POST `/words/example` | bearer `API_KEY` | Gemini example sentence and Vietnamese translation for any word (body `{ "word", "partOfSpeech"? }`) |
| GET `/docs`, `/docs-json` | Basic auth, if enabled | OpenAPI / Swagger UI |

Responses use the envelope `{ success, data, message, timestamp }` or `{ success: false, error: { code, message }, timestamp }`; details in [docs/architecture.md](docs/architecture.md).

## 🧰 Command reference

| Command | What it does |
|---|---|
| `pnpm start:dev` | `cf dev` |
| `pnpm typecheck` | regenerate `Env` types and run `tsc` |
| `pnpm test` | Vitest |
| `pnpm build` | `cf build` |
| `pnpm run deploy` | `cf deploy` |
| `pnpm generate:key` | print a random key (writes nothing) |
| `pnpm release [bump] [--dry-run]` | bump, tag and push; the tag deploys |
| `pnpm webhook [url] [--webhook-url <https url>] [--info]` | point Telegram at the deployed Worker (`POST /telegram/webhook/set`, then `GET /telegram/webhook/info`); `API_KEY` comes from `.env` and is never printed |
| `pnpm gas:push [--watch]` | push `gas/` to Google Apps Script (runs the GitHub workflow `gas.yml` on main) |
| `pnpm manage [action]` | interactive script menu |

## 🏗️ Project structure

```
src/
  index.ts, app.ts          entrypoint and app factory
  routes/                   health, telegram-webhook, telegram-admin, words
  services/                 lesson, word, telegram-template, telegram-bot (rules)
  repositories/             Vocabulary (Supabase), Chat (Telegram), State (KV), Example (Gemini) + ports
  lib/                      telegram.ts, supabase.ts, gemini.ts clients
  models/ constants/ schemas/
  common/                   http, auth, testing fakes, case, version
gas/                        Google Apps Script scheduler: sends a word at 7, 11, 14, 17, 21 h (see gas/README.md)
test/                       Vitest specs
docs/                       architecture, standards, deployment, AI rules, OpenSpec
```

## 🔄 Porting notes (GAS → Workers)

| Google Apps Script | Cloudflare Worker |
|---|---|
| `doPost(e)` | `POST /telegram/webhook` (secret header) |
| `doGet ?method=setWebhook / checkWebhook` | `POST /telegram/webhook/set`, `GET /telegram/webhook/info` |
| `PropertiesService` script properties | Workers KV `STATE`, keyed per chat |
| `UrlFetchApp` | `fetch` through `httpRequest` |
| `AppConstants` (keys in source) | secret bindings |
| replies always to `TELEGRAM_ME_ID` | replies to the update's chat, only if it is `TELEGRAM_CHAT_ID` |
| `LoggerUtil` tags | none; unexpected errors are logged by the error handler |
| rollup + babel + clasp, `scripts/*.sh` | Vite + `cf`, `pnpm release`, GitHub Actions |
