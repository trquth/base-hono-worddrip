# Tasks

## 1. Services

- [x] 1.1 `wordCard`, `nextWordCard`, `getLessonWords` in `src/services/word.service.ts`; `sendWord` uses `wordCard` (`telegram-bot.service.ts`); tests in `test/services/lessons-and-words.spec.ts`

## 2. Routes

- [x] 2.1 Schemas in `src/schemas/word.schema.ts`; `notFoundResponse`, `supabaseErrorResponse` in `src/common/http/openapi.ts`
- [x] 2.2 `wordsRoute` (`src/routes/words.route.ts`), mounted with `authMiddleware` on `/words/*` and `/lessons/*` in `src/app.ts`; tests in `test/routes/words.spec.ts`

## 3. Finish

- [x] 3.1 Docs: `docs/architecture.md` (routes, auth), `docs/ai-instructions.md`, `docs/deployment.md`, `README.md`
- [x] 3.2 `pnpm typecheck && pnpm build`
