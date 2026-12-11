# Proposal

## Why

Nothing shows whether the Worker can read the vocabulary until the bot fails a card and logs `SUPABASE_ERROR`, and that error never said why (a wrong key, a wrong URL, a missing function and a timeout all looked the same). One authenticated request should say whether Supabase is connected, and if not, why.

## What Changes

- `GET /health/supabase` (bearer `API_KEY`): reads the first lesson, its first word and that word's picture through the bot's own repository.
- Connected: 200 `{ status: "connected", empty, lessonPages, sample, durationMs }`.
- Failed: 503 `SUPABASE_ERROR` "Could not connect to Supabase." with `status: "error"`, `step`, `reason`, a fixed `hint`, and `upstreamStatus` / a code-like `upstreamCode` when Supabase answered.
- `rpc` (`src/lib/supabase.ts`) gives every `SUPABASE_ERROR` a safe `reason` (`not_configured`, `unauthorized`, `not_found`, `timeout`, `unreachable`, `invalid_response`, `http_error`) and Supabase's status and code; never the URL or key. An empty URL or key calls nothing.
- A missing picture is only `pictureFound: false`; the picture URL is never returned. `/` and `/health` stay public and unchanged.

## Capabilities

### New Capabilities

- `supabase-health`: the Supabase connection check.

### Modified Capabilities

None.

## Impact

`src/lib/supabase.ts`, `src/services/health.service.ts`, `src/schemas/health.schema.ts`, `src/routes/health.route.ts`, `src/common/http/openapi.ts`, `src/app.ts`, tests and docs. No new binding.
