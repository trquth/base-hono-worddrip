# Spec Delta

## Purpose

Read the vocabulary whichever form of the Supabase URL is configured.

## ADDED Requirements

### Requirement: Supabase URL forms

The system SHALL treat `SUPABASE_URL` values `https://<ref>.supabase.co`, with a trailing slash, or ending in `/rest/v1`, as the same project, calling `https://<ref>.supabase.co/rest/v1/rpc/<function>` and reading pictures from `https://<ref>.supabase.co/storage/v1/object/public/mc2-1000-basic-words-images/<category>__<picture>`.

#### Scenario: URL copied from the GAS project

- **WHEN** `SUPABASE_URL` is `https://<ref>.supabase.co/rest/v1` and `GET /health/supabase` is called with the bearer `API_KEY`
- **THEN** the lessons RPC is called at `https://<ref>.supabase.co/rest/v1/rpc/get_lessons_1000_basic_words_paging`
- **AND** it answers 200 with `status` `ok` when Supabase has data

#### Scenario: Bare project URL

- **WHEN** `SUPABASE_URL` is `https://<ref>.supabase.co/`
- **THEN** the same RPC and picture URLs are used
