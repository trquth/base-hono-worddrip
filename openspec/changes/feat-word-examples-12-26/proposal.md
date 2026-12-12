# Proposal

## Why

Gemini's example sentences had no topic, so they could be about anything. A learner of basic words gets more from sentences about situations they meet every day, such as daily life, communication and questions.

## What Changes

- The example prompt (`examplePrompt`, `src/lib/gemini.ts`) asks for a beginner (CEFR A1-A2) sentence set preferably in the topic of the word's lesson (`categoryTitle`), in a situation from daily life, communication or a question, otherwise in whichever topic fits the word best (a statement or a simple question), with common words and simple tenses, and a simple everyday situation when none fits.
- The topic lines are one constant, `EXAMPLE_TOPICS`. The word card and `POST /words/example` share the prompt, so both change; nothing else does (answer shape, checks, errors).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `word-examples`: the example is a beginner sentence on the topic of its lesson or another fitting everyday topic.

## Impact

`src/lib/gemini.ts`, `src/models/vocabulary.ts`, `test/lib/gemini.spec.ts`, `docs/architecture.md`, `README.md`.
