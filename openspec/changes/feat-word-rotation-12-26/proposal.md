# Proposal

## Why

The Apps Script scheduler calls `POST /words/send` five times a day, and both it and `POST /words/next` stop at `status: "done"` once the selected lesson is finished, so the daily words stop until someone picks another lesson.

## What Changes

- `POST /words/next` and `POST /words/send` serve the next word of the selected lesson; when that lesson is finished they select the next lesson in the store's order (a finished or empty one is skipped) and serve its next word.
- After the last word of the last lesson, every lesson's progress is cleared and the next call starts again from lesson 1, word 1.
- `done` is answered only when no lesson has any word. The Telegram Next Word button is unchanged: it still sends the lesson-done message.
- `nextWordInCourse` and `resetAllProgress` in `src/services/word.service.ts`.

## Capabilities

### New Capabilities

- `word-rotation`: the words API running through every lesson in order and starting over.

### Modified Capabilities

None.

## Impact

`src/services/word.service.ts`, `src/services/telegram-bot.service.ts`, `src/routes/words.route.ts` (descriptions), tests and docs. No schema or binding change.
