# Spec Delta

## Purpose

Let a client ask Gemini for an example sentence and its Vietnamese translation for any word.

## ADDED Requirements

### Requirement: Example for a word

The system SHALL answer `POST /words/example` with body `{ word, partOfSpeech? }` by asking Gemini for one short beginner sentence using the word and its Vietnamese translation, and SHALL answer `{ word, example: { en, vi } }`.

#### Scenario: Example written

- **WHEN** `POST /words/example` is called with the bearer `API_KEY` and `{ "word": "break time", "partOfSpeech": "noun" }`
- **THEN** it answers 200 with `data.word` `break time` and `data.example` `{ en, vi }`

#### Scenario: Gemini fails

- **WHEN** Gemini times out, is rate limited or answers something unusable
- **THEN** it answers 502 `GEMINI_ERROR` "Could not generate an example."

#### Scenario: Gemini turned off

- **WHEN** `GEMINI_API_KEY` is empty or `disabled`
- **THEN** it answers 503 `NOT_CONFIGURED` "Gemini is not configured."

### Requirement: Safe prompt input

The system SHALL reject, with 422 `VALIDATION_ERROR` and without calling Gemini, a `word` that is not 1-60 letters, spaces, `'` or `-` and a `partOfSpeech` that is not up to 20 letters or spaces; SHALL treat a missing, `null`, empty or blank `partOfSpeech` as not given; and SHALL drop any other body field.

#### Scenario: Quote in the word

- **WHEN** the body is `{ "word": "say \"hi\"" }`
- **THEN** it answers 422 `VALIDATION_ERROR` and Gemini is not called

#### Scenario: Empty part of speech

- **WHEN** the body is `{ "word": "do", "partOfSpeech": "" }` or `{ "word": "do", "partOfSpeech": null }`
- **THEN** it answers 200 and Gemini is asked with no part of speech

#### Scenario: Extra field

- **WHEN** the body is `{ "word": "apple", "meaning": "táo" }`
- **THEN** it answers 200 and `meaning` does not reach the prompt

### Requirement: Example API auth

The system SHALL require `Authorization: Bearer <API_KEY>` on `POST /words/example`.

#### Scenario: Missing key

- **WHEN** it is called without the key
- **THEN** it answers 401 `UNAUTHORIZED`
