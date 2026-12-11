# Spec Delta

## Purpose

Remember which words of a lesson a chat has seen, so no word is shown twice, and end a lesson with a message instead of starting over.

## ADDED Requirements

### Requirement: No repeated words in a lesson

The system SHALL save, per chat and per lesson, the words already shown and the position reached, and SHALL send only words that are not yet saved for that lesson.

#### Scenario: Words in order without repeats

- **WHEN** `POST /telegram/webhook` receives `start_learning` and then `next_word` for a selected lesson with the words alpha and beta
- **THEN** the webhook answers 200 with `{ handled: true }` each time
- **AND** the cards show alpha, then beta, each once

#### Scenario: Duplicate word in the data

- **WHEN** the lesson's words are alpha, alpha, beta
- **THEN** the cards show alpha, then beta, and alpha is not shown a second time

#### Scenario: Resume after switching lessons

- **WHEN** the chat has seen alpha in lesson 1, selects lesson 2, sees a word there, then selects lesson 1 again and presses `start_learning`
- **THEN** the next card is beta, not alpha

### Requirement: Lesson done

The system SHALL, when every word of the selected lesson has been shown, send a lesson-done message with the buttons "🔙 Back to Lessons" (`back_to_lessons`) and "🔁 Review again" (`review_lesson`) instead of a word.

#### Scenario: Past the last word

- **WHEN** `next_word` is pressed after the last word of the lesson "Schools" with 2 words
- **THEN** the bot sends "🎉 You have seen all *2* words of *Schools*\!" followed by "Press Review again to go through them once more\." (MarkdownV2) with those two buttons

#### Scenario: Review again

- **WHEN** `review_lesson` is pressed
- **THEN** the selected lesson's saved words are cleared and its first word is sent
- **AND** the saved words of every other lesson are kept

#### Scenario: No lesson selected

- **WHEN** `review_lesson` or `next_word` is pressed before any lesson is selected
- **THEN** the bot sends "📚 Please choose a lesson first: /all_lessons"
