# Proposal

## Why

A word can only be reached through the Telegram bot today. An HTTP API lets another client (a widget, a script, another app) get the next word to learn, or browse a lesson's words, with the same data the bot shows.

## What Changes

- `POST /words/next` (bearer `API_KEY`): the next word of `TELEGRAM_CHAT_ID`'s selected lesson, with its picture URL and AI example, as `{ status: "word" | "done" | "no-lesson", ... }`. It saves progress exactly like the Next Word button and sends nothing to Telegram. POST because it changes state.
- `GET /lessons/{lessonId}/words?page&pageSize` (bearer `API_KEY`): one page (at most 20) of a lesson's words with picture URLs. Read-only. Unknown lesson 404 `NOT_FOUND`.
- `word.service.ts` gains `wordCard` (picture and example in parallel, shared with the bot), `nextWordCard` and `getLessonWords`.

## Capabilities

### New Capabilities

- `words-api`: the two word endpoints.

### Modified Capabilities

None.

## Impact

`src/routes/words.route.ts`, `src/schemas/word.schema.ts`, `src/services/word.service.ts`, `src/services/telegram-bot.service.ts`, `src/common/http/openapi.ts`, `src/app.ts`, tests and docs. No new binding; `API_KEY` now also opens `/words/*` and `/lessons/*`.
