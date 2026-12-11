# Tasks

## 1. Port

- [x] 1.1 `ExampleInput` in `src/models/vocabulary.ts`; `ExampleRepository`, `GeminiExampleRepository`, `InMemoryExampleRepository` (records `inputs`), `examplePrompt` and `generateExample` take it; the prompt leaves out an empty meaning; test in `test/lib/gemini.spec.ts`

## 2. Endpoint

- [x] 2.1 `generateWordExample` in `src/services/word.service.ts`; `wordExampleBodySchema`, `wordExampleResultSchema` in `src/schemas/word.schema.ts`; `geminiErrorResponse` in `src/common/http/openapi.ts`
- [x] 2.2 `POST /words/example` in `src/routes/words.route.ts`; tests in `test/routes/words.spec.ts`

## 3. Finish

- [x] 3.1 Docs: `docs/architecture.md` (routes, AI examples), `README.md`
- [x] 3.2 `pnpm typecheck && pnpm build`
