# Spec Delta

## Purpose

Send the next word to the bot's chat on request, as the Next Word button does.

## ADDED Requirements

### Requirement: Send the next word

The system SHALL answer `POST /words/send` by sending, to `TELEGRAM_CHAT_ID` only, what the Next Word button sends (the next word card, the lesson-done message, or the pick-a-lesson message), saving progress the same way, and SHALL answer `{ status: "sent", word }`, `{ status: "done", total }` or `{ status: "no-lesson" }`.

#### Scenario: Word sent

- **WHEN** `POST /words/send` is called with the bearer `API_KEY` and the chat has selected a lesson with unseen words
- **THEN** the next word card is sent to `TELEGRAM_CHAT_ID` and it answers 200 with `{ status: "sent", word }`
- **AND** the next call sends the following word

#### Scenario: Lesson finished

- **WHEN** every word of the selected lesson has been shown
- **THEN** the lesson-done message is sent and it answers 200 with `{ status: "done", total }`

#### Scenario: No lesson selected

- **WHEN** the chat has not selected a lesson
- **THEN** "📚 Please choose a lesson first: /all\_lessons" is sent and it answers 200 with `{ status: "no-lesson" }`

#### Scenario: Telegram fails

- **WHEN** the message cannot be delivered
- **THEN** it answers 502 `TELEGRAM_ERROR`

### Requirement: Send auth

The system SHALL require `Authorization: Bearer <API_KEY>` on `POST /words/send` and SHALL send nothing without it.

#### Scenario: Missing key

- **WHEN** `POST /words/send` is called without the key
- **THEN** it answers 401 `UNAUTHORIZED` and nothing is sent
