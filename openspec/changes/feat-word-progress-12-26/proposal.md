# Proposal

## Why

"Next Word" pages through a lesson in order and silently starts over after the last word, so words repeat. Progress is also lost when the learner switches lessons, because one `word-paging:<chatId>` key restarts at page 1 whenever the lesson changes.

## What Changes

- The words shown are saved per chat and per lesson (`word-progress:<chatId>:<lessonId>`: `{ currentPage, totalPages, seen }`). A word is never shown twice in a lesson, including a word that appears twice in the data.
- Returning to a lesson resumes where it stopped.
- After the last word, the bot sends a "lesson done" message with **🔙 Back to Lessons** and **🔁 Review again** instead of starting over.
- New button `review_lesson`: clears the selected lesson's progress and sends its first word.
- The `word-paging:<chatId>` key is no longer used.

## Capabilities

### New Capabilities

- `word-progress`: per-lesson memory of shown words, the lesson-done message and Review again.

### Modified Capabilities

None.

## Impact

`src/services/word.service.ts`, `lesson.service.ts`, `telegram-bot.service.ts`, `telegram-template.service.ts`, `src/constants/telegram-keys.ts`, `src/models/vocabulary.ts`, tests and docs. Existing `word-paging` values in KV are ignored, so every lesson starts fresh once.
