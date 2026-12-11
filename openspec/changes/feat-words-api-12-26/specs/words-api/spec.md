# Spec Delta

## Purpose

Give the vocabulary to HTTP clients: the chat's next word, and a lesson's words page by page.

## ADDED Requirements

### Requirement: Next word for the chat

The system SHALL answer `POST /words/next` with the next unseen word of `TELEGRAM_CHAT_ID`'s selected lesson, its picture URL and its AI example, SHALL save the chat's progress as the Next Word button does, and SHALL send nothing to Telegram.

#### Scenario: A word

- **WHEN** `POST /words/next` is called with the bearer `API_KEY` and the chat has selected a lesson with unseen words
- **THEN** it answers 200 with `data.status` `word`, the `lesson`, the `word`, `pictureUrl` (null without a picture) and `example` (null when Gemini is off or fails)
- **AND** the next call answers the following word

#### Scenario: Lesson done

- **WHEN** every word of the selected lesson has been shown
- **THEN** it answers 200 with `{ status: "done", lesson, total }`

#### Scenario: No lesson selected

- **WHEN** the chat has not selected a lesson
- **THEN** it answers 200 with `{ status: "no-lesson" }`

### Requirement: Words of a lesson

The system SHALL answer `GET /lessons/{lessonId}/words` with one page of the lesson's words and their picture URLs, `page` defaulting to 1 and `pageSize` to 10 (at most 20), without changing any progress.

#### Scenario: A page

- **WHEN** `GET /lessons/lesson_id_1/words?page=1&pageSize=2` is called with the bearer `API_KEY`
- **THEN** it answers 200 with `{ lesson, currentPage: 1, totalPages, words }`, each word with `pictureUrl`

#### Scenario: Unknown lesson

- **WHEN** the lesson does not exist
- **THEN** it answers 404 `NOT_FOUND` "Lesson not found."

#### Scenario: Bad query

- **WHEN** `pageSize` is 21 or `page` is 0
- **THEN** it answers 422 `VALIDATION_ERROR`

### Requirement: Words API auth

The system SHALL require `Authorization: Bearer <API_KEY>` on both word endpoints.

#### Scenario: Missing key

- **WHEN** either endpoint is called without the key, or with only the webhook secret
- **THEN** it answers 401 `UNAUTHORIZED`
