# Tasks

## 1. Client and repository

- [x] 1.1 `src/lib/buzz.ts`: post to `/notify/telegram/me`, drop `chatId` from `BuzzTelegramMessage` and the body, update the doc comment.
- [x] 1.2 `src/repositories/chat.repository.ts` and `telegram-chat.repository.ts`: drop the `chatId` argument of `sendText` / `sendPhoto`.
- [x] 1.3 `src/common/testing/fakes.ts`: `InMemoryChatRepository` follows the new signatures.

## 2. Service

- [x] 2.1 `src/services/telegram-bot.service.ts`: update the `deps.chat.sendText` / `sendPhoto` calls; `chatId` stays for the whitelist and the KV keys.

## 3. Tests

- [x] 3.1 Buzz client test: URL is `/notify/telegram/me`, body has no `chatId`, 503 `NOT_CONFIGURED` from buzz becomes 502 `TELEGRAM_ERROR` with `upstreamCode`.
- [x] 3.2 `test/services/bot.spec.ts` and the `/words/send` route test follow the new signatures; the other-chat case still sends nothing.

## 4. Docs

- [x] 4.1 Docs: `docs/architecture.md` (Delivery through buzz), `docs/deployment.md` (`NOTIFY_API_KEY`, `TELEGRAM_CHAT_ID` rows; buzz's chat id must match), `docs/ai-instructions.md`, `README.md`.
- [x] 4.2 `pnpm typecheck && pnpm build && pnpm test`
