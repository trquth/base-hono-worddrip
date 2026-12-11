# Proposal

## Why

The Apps Script scheduler needs a Worker route that sends a word to Telegram by itself; `POST /words/next` only returns data.

## What Changes

- `POST /words/send` (bearer `API_KEY`, no body): sends the next word to `TELEGRAM_CHAT_ID` exactly as the Next Word button does (card, AI example, buttons, progress saved), or the lesson-done / pick-a-lesson message, and answers `{ status: "sent", word }`, `{ status: "done", total }` or `{ status: "no-lesson" }`.
- Unlike the webhook, failures are returned (502 `TELEGRAM_ERROR` or `SUPABASE_ERROR`, 503 `NOT_CONFIGURED` without `NOTIFY_API_KEY`), so the scheduler sees them.
- `sendWord` in `telegram-bot.service.ts` returns what it sent; `sendNextWord` exposes it.

## Capabilities

### New Capabilities

- `word-push`: sending the next word on request.

### Modified Capabilities

None.

## Impact

`src/services/telegram-bot.service.ts`, `src/schemas/word.schema.ts`, `src/routes/words.route.ts`, tests and docs.
