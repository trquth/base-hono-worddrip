# Proposal

## Why

Gemini's example sentences had no topic, so they could be about anything. A learner of basic words gets more from sentences about situations they meet every day: talking to people and working.

## What Changes

- The example prompt (`examplePrompt`, `src/lib/gemini.ts`) asks for a beginner (CEFR A1-A2) sentence set in everyday communication (talking, asking, messaging, phone calls) or at work (office, colleagues, meetings, emails), with common words and simple tenses, and a simple everyday situation when the word does not fit those topics.
- The topic lines are one constant, `EXAMPLE_TOPICS`. The word card and `POST /words/example` share the prompt, so both change; nothing else does (answer shape, checks, errors).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `word-examples`: the example is a beginner sentence about communication or work.

## Impact

`src/lib/gemini.ts`, `test/lib/gemini.spec.ts`, `docs/architecture.md`, `README.md`.
