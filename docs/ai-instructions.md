# AI instructions

- Read [architecture.md](architecture.md) and [coding-standards.md](coding-standards.md) before changing code; stack rules (`cf` CLI, no wrangler config, bindings) are in [AGENTS.md](../AGENTS.md).
- **Never log, store or echo a secret**: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `NOTIFY_API_KEY`, `SUPABASE_API_KEY`, `GEMINI_API_KEY`, `API_KEY`, the chat id, `SWAGGER_USER` and `SWAGGER_PASSWORD`. Local values live in `.env` (gitignored); never hard-code one in source (the GAS original did). Error messages and test snapshots must not contain them, and Telegram and Supabase URLs (the bot token is in the first) are never logged: outbound calls go through `httpRequest`, which keeps no URL in its errors. Messages are sent through buzz (`lib/buzz.ts`): the bot token goes only in that request's body over https (the chat id is never sent: `/notify/telegram/me` uses buzz's owner chat), the key only in its `Authorization` header, and none of them in an error.
- Secrets are `bindings.secret()` in `cloudflare.config.ts`; non-sensitive config is `bindings.text()`. After editing it, run `pnpm typecheck` to regenerate `Env`.
- Do not create Cloudflare resources (KV, D1, R2) or set IDs unless asked. Do not start `pnpm start:dev` to verify work; use `app.request` in tests.
- Follow the repository-service pattern ([architecture.md](architecture.md)). A new repository method is implemented in both the real class (`SupabaseVocabularyRepository`, `TelegramChatRepository`, `KvStateRepository`, `GeminiExampleRepository`) and the in-memory fake (`src/common/testing/fakes.ts`).
- The bot serves only `TELEGRAM_CHAT_ID`; never reply to, or act for, any other chat id, and never let a request choose the chat or bot. `POST /telegram/webhook` always answers 200 once authenticated (Telegram redelivers on any other status).
- Two separate secrets guard the routes: `TELEGRAM_WEBHOOK_SECRET` (webhook) and `API_KEY` (`/telegram/webhook/*`, `/words/*`, `/lessons`, `/lessons/*`, `/health/supabase`, `/health/gemini`). Do not add public routes besides `/`, `/health` and the favicon (`/favicon.svg`, `/favicon.ico`, a fixed SVG); a health check that touches a store or secret (`/health/supabase`, `/health/gemini`) takes the key.
- `gas/Code.gs` reads `API_KEY` and `WORKER_URL` from Script Properties: never write a key, token or URL default into it, and never log the key. Do not run `pnpm gas:push` unless asked (it pushes to the live Apps Script project).
- Gemini output is untrusted text: check its shape with zod, escape it like any dynamic value, and never let a Gemini failure stop a word card. The Gemini key goes only in the `x-goog-api-key` header, never in a URL.
- Bot messages are MarkdownV2: escape every dynamic value with `escapeMarkdownV2`; the only markup is what `telegram-template.service.ts` writes itself.
- Every new failure case gets an `ErrorCode` and a test. A bug fix comes with a test that fails without the fix.
- Features go through OpenSpec ([openspec.md](openspec.md)): propose, user confirms, apply, user reviews, archive. Stop for review after each applied change.
- List every planned change and wait for the user's confirmation before editing.
- Update `docs/` and `README.md` in the same task when behaviour, setup, routes, bindings or secrets change.
- Done means `pnpm typecheck && pnpm build && pnpm test` pass.
