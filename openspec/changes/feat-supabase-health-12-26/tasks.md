# Tasks

## 1. Check

- [x] 1.1 `rpc` failure `reason`, `upstreamStatus`, `upstreamCode`, and `not_configured` without a request (`src/lib/supabase.ts`); tests in `test/lib/supabase.spec.ts`
- [x] 1.2 `checkVocabulary` with `status: "connected"`, `empty`, and the 503 with `step`, `reason`, `hint` (`src/services/health.service.ts`); `vocabularyCheckSchema` in `src/schemas/health.schema.ts`; `supabaseUnavailableResponse` in `src/common/http/openapi.ts`
- [x] 1.3 `GET /health/supabase` in `src/routes/health.route.ts`, `authMiddleware` on that path in `src/app.ts`; tests in `test/routes/health.spec.ts`

## 2. Finish

- [x] 2.1 Docs: `docs/architecture.md` (routes, auth, services, lib), `docs/ai-instructions.md`, `docs/deployment.md`, `README.md`
- [x] 2.2 `pnpm typecheck && pnpm build`
