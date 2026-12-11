# Proposal

## Why

base-hono-goldping sends every Telegram message through the buzz notifier (base-hono-buzz) instead of calling the Bot API's `sendMessage` itself. Worddrip should send the same way, so both bots deliver through one service.

## What Changes

- Every text message and word card (`sendText`, `sendPhoto`) is posted to buzz's `POST /notify/telegram/messages` with `Authorization: Bearer <NOTIFY_API_KEY>`, as MarkdownV2, with `photoUrl` for picture cards and every keyboard row as `{ text, callbackData }` buttons. Buzz sends with Worddrip's own bot, so button presses still reach `/telegram/webhook`.
- `answerCallbackQuery`, `setWebhook` and `getWebhookInfo` stay direct Bot API calls; `sendMessage` and `sendPhoto` are removed from `lib/telegram.ts`.
- New secret `NOTIFY_API_KEY` (empty or `disabled`: nothing is sent, 503 `NOT_CONFIGURED`), text binding `BUZZ_URL` (default `https://buzz.tranquthien.workers.dev`) and the compatibility flag `global_fetch_strictly_public` (Cloudflare error 1042 otherwise).
- A buzz failure is 502 `TELEGRAM_ERROR` "Could not reach Telegram." with `upstreamStatus`, a code-like `upstreamCode` and `retryAfterSeconds`; no token, key or chat id in it.

## Capabilities

### New Capabilities

- `buzz-client`: sending Telegram messages through buzz (`lib/buzz.ts`).

### Modified Capabilities

None.

## Impact

`src/lib/buzz.ts`, `src/lib/telegram.ts`, `src/repositories/telegram-chat.repository.ts`, `src/app.ts`, `cloudflare.config.ts`, `.env.example`, `scripts/manage.sh`, tests and docs. Production needs the `NOTIFY_API_KEY` secret before the deploy, and buzz deployed with `POST /notify/telegram/messages`.
