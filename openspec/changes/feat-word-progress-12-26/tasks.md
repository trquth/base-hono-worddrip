# Tasks

## 1. Progress state

- [x] 1.1 `WordProgressState` in `src/models/vocabulary.ts` (replaces `WordPagingState`)
- [x] 1.2 `nextWord` returns `word | done | no-lesson`, skips seen words, saves per lesson; `resetLessonProgress` (`src/services/word.service.ts`); `getSelectedLesson` (`lesson.service.ts`); tests in `test/services/lessons-and-words.spec.ts`

## 2. Bot

- [x] 2.1 `TelegramKeys.REVIEW_LESSON`; `lessonDoneText`, `lessonDoneKeyboard` in `telegram-template.service.ts`; tests in `test/services/template.spec.ts`
- [x] 2.2 `sendWord` and the `review_lesson` case in `telegram-bot.service.ts`; tests in `test/services/bot.spec.ts`

## 3. Finish

- [x] 3.1 Docs: `docs/architecture.md` (behaviour and bot state tables), `README.md`
- [x] 3.2 `pnpm typecheck && pnpm build`
