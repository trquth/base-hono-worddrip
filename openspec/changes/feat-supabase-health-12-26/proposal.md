# Proposal

## Why

Nothing shows whether the Worker can read the vocabulary until the bot fails a card and logs `SUPABASE_ERROR`. One authenticated request should tell, after a deploy or a change of `SUPABASE_URL` / `SUPABASE_API_KEY`, whether Supabase answers and has data.

## What Changes

- `GET /health/supabase` (bearer `API_KEY`): reads the first lesson, its first word and that word's picture through the bot's own repository and answers `{ status: "ok" | "empty", lessonPages, sample, durationMs }`.
- A failed read is 502 `SUPABASE_ERROR` (no URL or key); a missing picture is only `pictureFound: false`; the picture URL is never returned.
- `/` and `/health` stay public and unchanged.

## Capabilities

### New Capabilities

- `supabase-health`: the Supabase connection check.

### Modified Capabilities

None.

## Impact

`src/services/health.service.ts`, `src/schemas/health.schema.ts`, `src/routes/health.route.ts`, `src/app.ts`, tests and docs. No new binding.
