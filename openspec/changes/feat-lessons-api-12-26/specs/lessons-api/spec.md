# Spec Delta

## Purpose

Give HTTP clients the full list of lessons in one call.

## ADDED Requirements

### Requirement: All lessons

The system SHALL answer `GET /lessons` with every lesson in the store's order as `{ total, lessons }`, each lesson `{ id, title, viTitle, sort, totalWord }`, reading every page from Supabase, and SHALL not change any chat's state.

#### Scenario: Lessons listed

- **WHEN** `GET /lessons` is called with the bearer `API_KEY` and the store has 250 lessons
- **THEN** it answers 200 with `total` 250 and all 250 lessons in order
- **AND** no chat's lesson-list position changes

#### Scenario: No lessons

- **WHEN** the store has no lessons
- **THEN** it answers 200 with `{ total: 0, lessons: [] }`

#### Scenario: Supabase fails

- **WHEN** Supabase cannot be read
- **THEN** it answers 502 `SUPABASE_ERROR` with the `reason`

### Requirement: All lessons auth

The system SHALL require `Authorization: Bearer <API_KEY>` on `GET /lessons`.

#### Scenario: Missing key

- **WHEN** `GET /lessons` is called without the key
- **THEN** it answers 401 `UNAUTHORIZED`
