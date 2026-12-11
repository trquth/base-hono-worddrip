# Proposal

## Why

The lessons are reachable only through the bot's paged list, which also moves the chat's position. A client needs the whole list in one call to show or pick lessons, without touching the bot.

## What Changes

- `GET /lessons` (bearer `API_KEY`): every lesson in the store's order as `{ total, lessons: [{ id, title, viTitle, sort, totalWord }] }`, read from Supabase 100 per call (at most 20 calls).
- Read-only: no chat's lesson-list position is saved.
- Supabase failing is 502 `SUPABASE_ERROR` with `reason`, `upstreamStatus` and `upstreamCode`.

## Capabilities

### New Capabilities

- `lessons-api`: the all-lessons endpoint.

### Modified Capabilities

None.

## Impact

`src/services/lesson.service.ts`, `src/schemas/word.schema.ts`, `src/routes/words.route.ts`, `src/app.ts`, tests and docs. `API_KEY` now also opens `/lessons`.
