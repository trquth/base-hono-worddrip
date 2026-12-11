# Spec Delta

## Purpose

Let the words API and the scheduler run through every lesson in order and start over after the last one.

## ADDED Requirements

### Requirement: Next word across lessons

The system SHALL answer `POST /words/next` and `POST /words/send` with the next unseen word of the selected lesson and, when that lesson is finished, SHALL select the next lesson in the store's order (skipping a finished or empty one) and serve its next word.

#### Scenario: Same lesson

- **WHEN** `POST /words/next` is called with the bearer `API_KEY` and the selected lesson has unseen words
- **THEN** it answers 200 with `{ status: "word" }` and the next word of that lesson

#### Scenario: Next lesson

- **WHEN** `POST /words/next` is called after the last word of a lesson that is not the last lesson
- **THEN** it answers 200 with `{ status: "word" }`, the first unseen word of the next lesson, and that lesson as `lesson`
- **AND** that lesson becomes the selected lesson

#### Scenario: Send moves on

- **WHEN** `POST /words/send` is called after the last word of a lesson that is not the last lesson
- **THEN** the next lesson's word card is sent to `TELEGRAM_CHAT_ID` and it answers 200 with `{ status: "sent", word }`
- **AND** no "🎉 You have seen all" message is sent

### Requirement: Restart after the last lesson

The system SHALL, when `POST /words/next` or `POST /words/send` is called after the last word of the last lesson, clear every lesson's progress for the chat, select the first lesson and serve its first word; it SHALL answer `{ status: "done" }` only when no lesson has any word.

#### Scenario: Course restarts

- **WHEN** every word of the last lesson has been shown and `POST /words/next` is called
- **THEN** it answers 200 with `{ status: "word" }` and the first word of the first lesson
- **AND** every lesson's progress is `{ currentPage: 0, totalPages: 0, seen: [] }` apart from that word

#### Scenario: No words at all

- **WHEN** there are lessons but none has a word and `POST /words/next` is called
- **THEN** it answers 200 with `{ status: "done", total: 0 }`

#### Scenario: Button unchanged

- **WHEN** the Next Word button is pressed after the last word of the selected lesson
- **THEN** the bot sends "🎉 You have seen all *N* words of *Title*" with Back to Lessons / Review again, as before
