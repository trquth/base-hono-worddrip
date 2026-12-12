# Spec Delta

## Purpose

Show the AI example instead of the dictionary example, and the dictionary example only when there is no AI example.

## MODIFIED Requirements

### Requirement: AI example on the word card

The system SHALL ask Gemini for one short English example sentence that uses the word, written for a beginner (CEFR A1-A2) and set preferably in the topic of the word's lesson, in a situation from daily life, communication or a question, otherwise in whichever topic fits the word best (daily life, communication, questions, family and friends, school, travel, health, hobbies or work), or in a simple everyday situation when none fits, and its Vietnamese translation, each time it sends a word card, and SHALL show them on the card in place of the stored example, which appears only when there is no AI example.

#### Scenario: Card with an AI example

- **WHEN** `POST /telegram/webhook` receives the button `next_word` (or `start_learning`) from the configured chat and Gemini answers `{"en":"The students sit in the sentence class.","vi":"..."}`
- **THEN** the webhook answers 200 with `{ handled: true }`
- **AND** the word card ends with the line `✨ AI Ex. ` followed by the sentence with the word in bold capitals, and the line `🇻🇳 ` followed by the translation, both escaped for MarkdownV2
- **AND** the card has no `📝 Ex.` line

#### Scenario: Gemini fails

- **WHEN** a word card is sent and the Gemini call fails (non-2xx, 429, timeout, or an answer without a non-empty `en` and `vi` of at most 300 characters)
- **THEN** the card is sent with its picture and buttons exactly as without the feature, ending with the stored example on the line `📝 Ex. `
- **AND** the failure is logged with the code `GEMINI_ERROR` only, never the key or the URL

#### Scenario: Gemini turned off

- **WHEN** `GEMINI_API_KEY` is empty or `disabled`
- **THEN** no request is sent to Gemini and the card is sent without the AI lines, ending with the stored example on the line `📝 Ex. `

#### Scenario: Prompt topic and level

- **WHEN** Gemini is asked for an example of a word that belongs to a lesson
- **THEN** the prompt asks for a beginner (CEFR A1-A2) sentence names the word's lesson as the preferred topic (in a situation from daily life, communication or a question) and lists the other topics as the fallback, with a simple everyday situation last, and allows a statement or a simple question

#### Scenario: Prompt without a lesson

- **WHEN** `POST /words/example` asks Gemini for an example of a word, which has no lesson
- **THEN** the prompt lists the broad topics and does not mention a lesson
