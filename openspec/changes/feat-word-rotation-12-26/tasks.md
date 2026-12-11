# Tasks

## 1. Service

- [x] 1.1 `nextWordInCourse` and `resetAllProgress` in `src/services/word.service.ts`; `nextWordCard` uses it; tests in `test/services/lessons-and-words.spec.ts`
- [x] 1.2 `sendResult` split out of `sendWord`; `sendNextWord` uses `nextWordInCourse` in `src/services/telegram-bot.service.ts`; the button keeps `nextWord`

## 2. Routes

- [x] 2.1 Descriptions of `POST /words/next` and `POST /words/send` in `src/routes/words.route.ts`; tests in `test/routes/words.spec.ts`

## 3. Finish

- [x] 3.1 Docs: `docs/architecture.md` (routes, bot state), `README.md`, `gas/README.md`
- [x] 3.2 `pnpm typecheck && pnpm build`
