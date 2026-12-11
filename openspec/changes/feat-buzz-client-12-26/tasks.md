# Tasks

## 1. Client

- [x] 1.1 `sendTelegramMessage` in `src/lib/buzz.ts` (MarkdownV2, `photoUrl`, all keyboard rows, error mapping); tests in `test/lib/buzz.spec.ts`
- [x] 1.2 Remove `sendMessage`, `sendPhoto` from `src/lib/telegram.ts`; tests in `test/lib/telegram.spec.ts`

## 2. Wiring

- [x] 2.1 `NOTIFY_API_KEY`, `BUZZ_URL`, `global_fetch_strictly_public` in `cloudflare.config.ts`; `.env.example`; `scripts/manage.sh` env check and `test/scripts/manage.spec.ts`
- [x] 2.2 `TelegramChatRepository(botToken, buzz)` sends through buzz, 503 `NOT_CONFIGURED` without a key; `createBot` in `src/app.ts`; tests in `test/lib/buzz.spec.ts`

## 3. Finish

- [x] 3.1 Docs: `docs/architecture.md` (layers, delivery through buzz), `docs/deployment.md`, `docs/coding-standards.md`, `docs/ai-instructions.md`, `docs/README.md`, `README.md`
- [x] 3.2 `pnpm typecheck && pnpm build`
