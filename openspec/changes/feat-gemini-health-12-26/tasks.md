# Tasks

## 1. Client and repository

- [x] 1.1 `getModel` and `GeminiFailureReason` in `src/lib/gemini.ts`; tests in `test/lib/gemini.spec.ts`
- [x] 1.2 `ExampleWriterInfo` in `src/models/vocabulary.ts`; `checkConnection` on `ExampleRepository`, `GeminiExampleRepository` and `InMemoryExampleRepository`

## 2. Route

- [x] 2.1 `checkGemini` and `GEMINI_HINTS` in `src/services/health.service.ts`; `geminiCheckSchema`; `geminiUnavailableResponse`
- [x] 2.2 `GET /health/gemini` in `src/routes/health.route.ts`, behind `authMiddleware` in `src/app.ts`; tests in `test/routes/health.spec.ts`

## 3. Finish

- [x] 3.1 Docs: `docs/architecture.md` (routes, auth, services), `docs/deployment.md` (API_KEY, first-deploy check), `docs/ai-instructions.md`, `README.md`
- [x] 3.2 `pnpm typecheck && pnpm build`
