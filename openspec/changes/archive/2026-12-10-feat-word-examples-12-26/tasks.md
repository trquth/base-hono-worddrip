# Tasks

## 1. Gemini client and port

- [x] 1.1 `ErrorCode.GEMINI_ERROR` in `src/common/http/error-code.ts`
- [x] 1.2 `WordExample` in `src/models/vocabulary.ts`
- [x] 1.3 `src/lib/gemini.ts`: `generateExample(creds, word)` through `httpRequest`, zod check of the answer; tests in `test/lib/gemini.spec.ts`
- [x] 1.4 `ExampleRepository` (`src/repositories/example.repository.ts`), `GeminiExampleRepository` (no call when the key is empty or `disabled`), `InMemoryExampleRepository` in `src/common/testing/fakes.ts`

## 2. Word card

- [x] 2.1 `wordMeaningText(word, example?)` in `telegram-template.service.ts`; tests in `test/services/template.spec.ts`
- [x] 2.2 `sendWord` in `telegram-bot.service.ts` fetches the example with the picture, falls back on failure; `BotDeps.examples`; tests in `test/services/bot.spec.ts`
- [x] 2.3 `createBot` in `src/app.ts`; `GEMINI_API_KEY` and `GEMINI_MODEL` in `cloudflare.config.ts`, `.env.example`, `scripts/manage.sh`

## 3. Finish

- [x] 3.1 Docs: `docs/architecture.md`, `docs/deployment.md`, `docs/ai-instructions.md`, `README.md`
- [x] 3.2 `pnpm typecheck && pnpm build`
