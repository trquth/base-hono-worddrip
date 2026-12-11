# Proposal

## Why

The Gemini model is fixed in `GEMINI_MODEL`: a newer free model needs an edit and a deploy, and when that one model is gone, overloaded or out of its daily free quota, every card loses its AI example.

## What Changes

- Once a day the Worker lists the models the key may use (`GET v1beta/models`) and ranks the stable Flash-Lite, then Flash, models newest first, with `GEMINI_MODEL` last (`listModels`, `rankModels` in `src/lib/gemini.ts`).
- Each example tries, right after a refresh, the newest model first; between refreshes, the model that last answered. A model problem (404, 429, 5xx, timeout, unreachable) moves on to the next model, at most 3 per example; a wrong key fails at once.
- The model that answers is saved in KV under `gemini-model` (`{ model, candidates, discoveredAt }`), written only when it changes.
- `generateExample` errors carry a safe `reason`. `GET /health/gemini` reports the model tried first, `candidates` and `discoveredAt`.

## Capabilities

### New Capabilities

- `gemini-model-selection`: choosing the Gemini model automatically, with fallback and a saved choice.

### Modified Capabilities

None.

## Impact

`src/lib/gemini.ts`, `src/repositories/gemini-example.repository.ts`, `src/app.ts`, `src/models/vocabulary.ts`, `src/common/testing/fakes.ts`, `src/services/health.service.ts`, `src/schemas/health.schema.ts`, `src/routes/health.route.ts`, tests and docs. `GEMINI_MODEL` becomes the fallback; no new binding (the existing `STATE` KV is used).
