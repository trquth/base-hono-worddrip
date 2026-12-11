# Proposal

## Why

A wrong `GEMINI_API_KEY` or `GEMINI_MODEL` only shows as word cards without an AI example and a `GEMINI_ERROR` line in the logs. There is no way to check the Gemini setup on its own, as `/health/supabase` does for Supabase.

## What Changes

- `GET /health/gemini` (bearer `API_KEY`): looks up `GEMINI_MODEL` with `GEMINI_API_KEY` (`GET models/<model>`, nothing generated, no generation quota spent) and answers 200 `{ status: "connected", model, displayName, durationMs }`.
- A failure is 503 `GEMINI_ERROR` "Could not connect to Gemini." with `status: "error"`, a `reason` (`unauthorized`, `model_not_found`, `rate_limited`, `timeout`, `unreachable`, `invalid_response`, `http_error`), a fixed `hint`, and Google's `upstreamStatus` and code-like `upstreamCode` (e.g. `API_KEY_INVALID`) when it answered. Gemini off (key empty or `disabled`) is 503 `NOT_CONFIGURED` "Gemini is not configured.".
- `getModel` in `src/lib/gemini.ts`; `ExampleRepository.checkConnection` (Gemini and in-memory); `checkGemini` in `src/services/health.service.ts`.

## Capabilities

### New Capabilities

- `gemini-health`: checking the Gemini connection on request.

### Modified Capabilities

None.

## Impact

`src/lib/gemini.ts`, `src/models/vocabulary.ts`, `src/repositories/example.repository.ts`, `src/repositories/gemini-example.repository.ts`, `src/common/testing/fakes.ts`, `src/services/health.service.ts`, `src/schemas/health.schema.ts`, `src/common/http/openapi.ts`, `src/routes/health.route.ts`, `src/app.ts`, tests and docs.
