# Spec Delta

## Purpose

Tell, with one request, whether the Worker can read the vocabulary in Supabase.

## ADDED Requirements

### Requirement: Supabase check

The system SHALL answer `GET /health/supabase` by reading the first lesson, that lesson's first word and the word's picture through the vocabulary repository, and SHALL answer `{ status, lessonPages, sample, durationMs }` without the picture URL.

#### Scenario: Supabase answers with data

- **WHEN** `GET /health/supabase` is called with the bearer `API_KEY` and Supabase has lessons and words
- **THEN** it answers 200 with `status` `ok`, `lessonPages`, and `sample` `{ lessonId, lessonTitle, word, pictureFound }`

#### Scenario: Missing picture

- **WHEN** the first word's picture does not exist
- **THEN** it answers 200 with `sample.pictureFound` false

#### Scenario: No data

- **WHEN** Supabase has no lessons, or the first lesson has no words
- **THEN** it answers 200 with `status` `empty`, and `sample` null or `sample.word` null

#### Scenario: Supabase fails

- **WHEN** a read fails (wrong URL or key, Supabase down)
- **THEN** it answers 502 `SUPABASE_ERROR` "Could not read the vocabulary store." with neither the URL nor the key in the body

### Requirement: Supabase check auth

The system SHALL require `Authorization: Bearer <API_KEY>` on `GET /health/supabase` and SHALL keep `GET /health` public.

#### Scenario: Missing key

- **WHEN** `GET /health/supabase` is called without the key, or with only the webhook secret
- **THEN** it answers 401 `UNAUTHORIZED`
- **AND** `GET /health` still answers 200
