# Proposal

## Why

Every bot message is sent through buzz's `POST /notify/telegram/messages` with Worddrip's bot token and `TELEGRAM_CHAT_ID` in the body. Buzz now has `POST /notify/telegram/me`, which takes the same content (MarkdownV2, `photoUrl`, `buttons`) but always sends to buzz's own owner chat, so no chat id has to travel in a request and a caller can never pick the destination. `TELEGRAM_CHAT_ID` cannot be removed from Worddrip: it still whitelists incoming updates and keys the per-chat KV state.

## What Changes

- `lib/buzz.ts` posts to `POST /notify/telegram/me` and no longer sends `chatId`.
- `ChatRepository.sendText` / `sendPhoto` lose their `chatId` argument (the destination is buzz's); the in-memory fake follows.
- The bot service keeps `chatId` only for the incoming-update whitelist and the KV state keys; `POST /words/send` still resolves its state from `TELEGRAM_CHAT_ID`.
- Docs and README describe the new route and the requirement that buzz's `TELEGRAM_CHAT_ID` equals Worddrip's.
- Prerequisite outside this repo: buzz with `/notify/telegram/me` is deployed (its change `feat-me-notify-12-26` is not yet committed).

## Capabilities

### New Capabilities

- `buzz-me-delivery`: bot messages are delivered through buzz's owner-chat route with no chat id in the request. It supersedes the "Messages go through buzz" requirement of `feat-buzz-client-12-26` (not archived yet, so it cannot be MODIFIED); archive that change first or drop its first requirement when archiving.

### Modified Capabilities

None.

## Impact

- Code: `src/lib/buzz.ts`, `src/repositories/chat.repository.ts`, `src/repositories/telegram-chat.repository.ts`, `src/common/testing/fakes.ts`, `src/services/telegram-bot.service.ts`, tests (`test/lib`, `test/services/bot.spec.ts`).
- Docs: `docs/architecture.md`, `docs/deployment.md`, `docs/ai-instructions.md`, `README.md`.
- Deploy order: buzz first, then Worddrip. If buzz's `TELEGRAM_CHAT_ID` differs from Worddrip's, replies go to a chat the whitelist does not serve.
- No new binding; `TELEGRAM_CHAT_ID` stays.
