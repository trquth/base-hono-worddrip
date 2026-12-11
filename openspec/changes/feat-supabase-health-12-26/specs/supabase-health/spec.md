# Spec Delta

## Purpose

Tell, with one request, whether the Worker is connected to Supabase, and if not, why.

## ADDED Requirements

### Requirement: Supabase check

The system SHALL answer `GET /health/supabase` by reading the first lesson, that lesson's first word and the word's picture through the vocabulary repository, and SHALL answer 200 `{ status: "connected", empty, lessonPages, sample, durationMs }` without the picture URL.

#### Scenario: Supabase answers with data

- **WHEN** `GET /health/supabase` is called with the bearer `API_KEY` and Supabase has lessons and words
- **THEN** it answers 200 with `status` `connected`, `empty` false, `lessonPages`, and `sample` `{ lessonId, lessonTitle, word, pictureFound }`

#### Scenario: Missing picture

- **WHEN** the first word's picture does not exist
- **THEN** it answers 200 with `status` `connected` and `sample.pictureFound` false

#### Scenario: No data

- **WHEN** Supabase has no lessons, or the first lesson has no words
- **THEN** it answers 200 with `status` `connected`, `empty` true, and `sample` null or `sample.word` null

### Requirement: Supabase failure details

The system SHALL answer a failed read with 503 `SUPABASE_ERROR` "Could not connect to Supabase." carrying `status: "error"`, the failing `step` (`lessons` or `words`), a `reason` (`not_configured`, `unauthorized`, `not_found`, `timeout`, `unreachable`, `invalid_response` or `http_error`), a fixed `hint`, and, when Supabase answered, `upstreamStatus` and an `upstreamCode` matching `^[A-Z0-9]{1,12}$`, and SHALL never include the URL or the key.

#### Scenario: Wrong key

- **WHEN** Supabase answers 401 to the lessons read
- **THEN** it answers 503 `SUPABASE_ERROR` with `status` `error`, `step` `lessons`, `reason` `unauthorized`, `hint` "Check SUPABASE_API_KEY (the project's anon key).", `upstreamStatus` 401

#### Scenario: Missing function or wrong URL

- **WHEN** Supabase answers 404 with `{ "code": "PGRST202" }`
- **THEN** it answers 503 with `reason` `not_found`, `upstreamStatus` 404, `upstreamCode` `PGRST202`, and neither the URL nor the key in the body

#### Scenario: Not configured

- **WHEN** `SUPABASE_URL` or `SUPABASE_API_KEY` is empty
- **THEN** no request is sent and it answers 503 with `reason` `not_configured` and `hint` "Set SUPABASE_URL and SUPABASE_API_KEY."

### Requirement: Supabase check auth

The system SHALL require `Authorization: Bearer <API_KEY>` on `GET /health/supabase` and SHALL keep `GET /health` public.

#### Scenario: Missing key

- **WHEN** `GET /health/supabase` is called without the key, or with only the webhook secret
- **THEN** it answers 401 `UNAUTHORIZED`
- **AND** `GET /health` still answers 200
