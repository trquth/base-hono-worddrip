# Spec Delta

## Purpose

Use the newest free Gemini model without a deploy, fall back to an older one when it fails, and remember the one that works.

## ADDED Requirements

### Requirement: Rank the free models

The system SHALL, when its saved model list is missing or older than a day, list the models the key may use and rank the stable `gemini-<version>-flash-lite` models newest first, then the stable `gemini-<version>-flash` models newest first, then `GEMINI_MODEL`, leaving out preview, experimental, `-latest`, numbered and non-text models.

#### Scenario: Newest model first

- **WHEN** Gemini lists `gemini-2.5-flash-lite`, `gemini-3.5-flash-lite`, `gemini-3-flash-lite`, `gemini-3.5-flash` and `gemini-3.5-flash-lite-preview-11-2026`
- **THEN** the models are tried in the order `gemini-3.5-flash-lite`, `gemini-3-flash-lite`, `gemini-2.5-flash-lite`, `gemini-3.5-flash`, then `GEMINI_MODEL`

#### Scenario: List unreadable

- **WHEN** the model list cannot be read and nothing is saved
- **THEN** `GEMINI_MODEL` is used and the list is asked for again on the next example

### Requirement: Fall back and remember

The system SHALL try the next ranked model when a model answers 404, 429 or 5xx, times out or cannot be reached, at most 3 models per example; SHALL fail at once on a wrong key; and SHALL save the model that answered under the KV key `gemini-model`, trying it first until the next daily refresh.

#### Scenario: Newest model fails

- **WHEN** the newest model answers 429 and the next one answers
- **THEN** the example comes from the next model and that model is saved

#### Scenario: Saved model reused

- **WHEN** an example is asked within a day of the last refresh
- **THEN** the saved model is tried first and the model list is not read

#### Scenario: Daily refresh

- **WHEN** the saved list is a day old and Gemini lists a newer stable Flash-Lite model
- **THEN** the newer model is tried first and saved when it answers

#### Scenario: Wrong key

- **WHEN** a model answers 400 `API_KEY_INVALID`
- **THEN** no other model is tried and the example fails with `GEMINI_ERROR` and `reason: "unauthorized"`

#### Scenario: Every model fails

- **WHEN** three models in turn fail with model problems
- **THEN** the card is sent without an AI example and `POST /words/example` answers 502 `GEMINI_ERROR`

### Requirement: Report the chosen model

The system SHALL answer `GET /health/gemini` with the model the next example tries first, the ranked `candidates` and `discoveredAt`, without generating anything.

#### Scenario: Health shows the choice

- **WHEN** `GET /health/gemini` is called with the bearer `API_KEY` and Gemini knows the first model
- **THEN** it answers 200 with `status: "connected"`, `model`, `candidates` and `discoveredAt`
