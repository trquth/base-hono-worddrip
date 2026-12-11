# Proposal

## Why

Each word card shows one stored example sentence, the same one every time. A fresh, simple example on every card, with its Vietnamese translation, gives the learner more context. Gemini's free tier can write it at no cost.

## What Changes

- Every word card (`start_learning`, `next_word`) asks Gemini for one new short English sentence that uses the word, plus its Vietnamese translation, and adds two lines to the card: `🤖 AI: …` (the word highlighted) and `🇻🇳 …`.
- If Gemini is off (`GEMINI_API_KEY` empty or `disabled`), slow (8 s timeout), rate limited or answers something unusable, the card is sent exactly as before and the failure is logged as `GEMINI_ERROR`.
- New port `ExampleRepository` with `GeminiExampleRepository` (`src/lib/gemini.ts`) and an in-memory fake.
- New secret `GEMINI_API_KEY` and text binding `GEMINI_MODEL` (default `gemini-3.5-flash-lite`); new `ErrorCode.GEMINI_ERROR`.

## Capabilities

### New Capabilities

- `word-examples`: the AI example sentence on the word card and the Gemini client.

### Modified Capabilities

None (no capability is archived yet).

## Impact

`src/lib/gemini.ts`, `src/repositories/example.repository.ts`, `src/repositories/gemini-example.repository.ts`, `src/services/telegram-bot.service.ts`, `src/services/telegram-template.service.ts`, `src/app.ts`, `src/common/http/error-code.ts`, `src/common/testing/fakes.ts`, `cloudflare.config.ts`, `.env.example`, tests and docs. One extra outbound call per word card; Gemini free-tier daily limits apply.
