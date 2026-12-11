# Tasks

## 1. Client

- [x] 1.1 `listModels`, `rankModels`, `isModelProblem` in `src/lib/gemini.ts`; `generateExample` errors carry a `reason`; tests in `test/repositories/gemini-model.spec.ts`, `test/lib/gemini.spec.ts`

## 2. Repository

- [x] 2.1 Model choice, fallback (3 tries) and the saved `gemini-model` KV key in `GeminiExampleRepository`; `src/app.ts` passes it the `STATE` repository; tests in `test/repositories/gemini-model.spec.ts`
- [x] 2.2 `ExampleWriterInfo` gains `candidates`, `discoveredAt`; `GET /health/gemini` reports them (`checkGemini`, `geminiCheckSchema`); fake updated

## 3. Finish

- [x] 3.1 Docs: `docs/architecture.md` (AI examples, bot state, routes), `docs/deployment.md` (`GEMINI_MODEL`, health check), `README.md`
- [x] 3.2 `pnpm typecheck && pnpm build`
