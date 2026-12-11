# Spec Delta

## Purpose

Check, on request, that the Worker can reach Gemini with its key and model.

## ADDED Requirements

### Requirement: Gemini connection check

The system SHALL answer `GET /health/gemini` by looking up `GEMINI_MODEL` with `GEMINI_API_KEY`, without generating anything, and SHALL answer `{ status: "connected", model, displayName, durationMs }` when Gemini knows the model.

#### Scenario: Connected

- **WHEN** `GET /health/gemini` is called with the bearer `API_KEY` and Gemini answers the model lookup
- **THEN** it answers 200 with `status: "connected"` and the model

#### Scenario: Wrong key

- **WHEN** Gemini answers 400 with `API_KEY_INVALID`
- **THEN** it answers 503 `GEMINI_ERROR` "Could not connect to Gemini." with `status: "error"`, `reason: "unauthorized"`, the hint "Check GEMINI_API_KEY (a key from Google AI Studio).", `upstreamStatus: 400` and `upstreamCode: "API_KEY_INVALID"`
- **AND** neither the key nor the URL appears in the answer

#### Scenario: Unknown model

- **WHEN** Gemini answers 404
- **THEN** it answers 503 `GEMINI_ERROR` with `reason: "model_not_found"`

#### Scenario: Gemini off

- **WHEN** `GEMINI_API_KEY` is empty or `disabled`
- **THEN** it answers 503 `NOT_CONFIGURED` "Gemini is not configured." and calls nothing

### Requirement: Gemini check auth

The system SHALL require `Authorization: Bearer <API_KEY>` on `GET /health/gemini`.

#### Scenario: Missing key

- **WHEN** `GET /health/gemini` is called without the key
- **THEN** it answers 401 `UNAUTHORIZED`
