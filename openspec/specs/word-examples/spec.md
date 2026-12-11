# word-examples Specification

## Purpose
Add a Gemini-generated example sentence, with its Vietnamese translation, to every word card, without ever blocking the card.

## Requirements

### Requirement: AI example on the word card

The system SHALL ask Gemini for one short English example sentence that uses the word, and its Vietnamese translation, each time it sends a word card, and SHALL add them to the card under the stored example.

#### Scenario: Card with an AI example

- **WHEN** `POST /telegram/webhook` receives the button `next_word` (or `start_learning`) from the configured chat and Gemini answers `{"en":"The students sit in the sentence class.","vi":"..."}`
- **THEN** the webhook answers 200 with `{ handled: true }`
- **AND** the word card ends with the line `🤖 AI: ` followed by the sentence with the word in bold capitals, and the line `🇻🇳 ` followed by the translation, both escaped for MarkdownV2

#### Scenario: Gemini fails

- **WHEN** a word card is sent and the Gemini call fails (non-2xx, 429, timeout, or an answer without a non-empty `en` and `vi` of at most 300 characters)
- **THEN** the card is sent with its picture and buttons exactly as without the feature
- **AND** the failure is logged with the code `GEMINI_ERROR` only, never the key or the URL

#### Scenario: Gemini turned off

- **WHEN** `GEMINI_API_KEY` is empty or `disabled`
- **THEN** no request is sent to Gemini and the card is sent without the AI lines

### Requirement: Gemini client

The system SHALL call `POST https://generativelanguage.googleapis.com/v1beta/models/<GEMINI_MODEL>:generateContent` through `httpRequest`, with the key only in the `x-goog-api-key` header, an 8 second timeout and a JSON response schema `{ en, vi }`, and SHALL turn every failure into a 502 `GEMINI_ERROR` with the message "Could not generate an example.".

#### Scenario: Successful call

- **WHEN** Gemini answers 200 with a candidate whose text is `{"en":"...","vi":"..."}`
- **THEN** the client returns `{ en, vi }` trimmed

#### Scenario: Failed call

- **WHEN** Gemini answers a non-2xx status, times out, or returns text that is not valid JSON of that shape
- **THEN** the client throws 502 `GEMINI_ERROR` "Could not generate an example." whose message and fields contain neither the key nor the URL
