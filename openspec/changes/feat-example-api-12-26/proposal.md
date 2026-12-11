# Proposal

## Why

Gemini examples exist only inside the bot's word card. An API lets a client ask Gemini for an example sentence for any word, even one that is not in a lesson.

## What Changes

- `POST /words/example` (bearer `API_KEY`), body `{ word, partOfSpeech? }`: answers `{ word, example: { en, vi } }` from Gemini.
- Both body fields go into the prompt, so each is narrow (word: letters, spaces, `'`, `-`; partOfSpeech: letters and spaces); other fields are dropped; a bad body is 422.
- A Gemini failure is 502 `GEMINI_ERROR`, Gemini turned off is 503 `NOT_CONFIGURED`; the card keeps swallowing failures as before.
- `ExampleRepository.generate` takes `ExampleInput` (`enWord`, `meaning`, `enPosition`) instead of a whole `WordModel`; the prompt leaves out an empty meaning.

## Capabilities

### New Capabilities

- `example-api`: the example endpoint.

### Modified Capabilities

None.

## Impact

`src/routes/words.route.ts`, `src/schemas/word.schema.ts`, `src/services/word.service.ts`, `src/lib/gemini.ts`, `src/repositories/example.repository.ts`, `src/repositories/gemini-example.repository.ts`, `src/common/testing/fakes.ts`, `src/models/vocabulary.ts`, `src/common/http/openapi.ts`, tests and docs. Each call uses one request of Gemini's free-tier daily limit.
