# Spec Delta

## Purpose

Send the bot's Telegram messages and word cards through the buzz notifier with Worddrip's own bot.

## ADDED Requirements

### Requirement: Messages go through buzz

The system SHALL send every bot message as MarkdownV2 to buzz's `POST /notify/telegram/messages` with `Authorization: Bearer <NOTIFY_API_KEY>`, Worddrip's bot token and the chat id in the body, the picture as `photoUrl` with the text as its caption, and every keyboard row as `{ text, callbackData }` buttons.

#### Scenario: Word card with a picture

- **WHEN** `POST /telegram/webhook` receives `start_learning` for a selected lesson whose next word has a picture
- **THEN** buzz receives one request with `parseMode` `MarkdownV2`, `photoUrl` set to the picture and the card's buttons
- **AND** the webhook answers 200 with `{ handled: true }`

#### Scenario: Button presses still answered directly

- **WHEN** a button is pressed
- **THEN** `answerCallbackQuery` is called on the Bot API directly, not through buzz

### Requirement: Buzz failures

The system SHALL turn any buzz failure into 502 `TELEGRAM_ERROR` "Could not reach Telegram." carrying `upstreamStatus`, `upstreamCode` only when it matches `^[A-Z_]{1,40}$`, and `retryAfterSeconds` when buzz sends one, and SHALL never put the bot token, the buzz key or the chat id in the error.

#### Scenario: Rate limited

- **WHEN** buzz answers 502 with `error.code` `TELEGRAM_ERROR` and `retryAfterSeconds` 7
- **THEN** the error is 502 `TELEGRAM_ERROR` with `{ upstreamStatus: 502, upstreamCode: "TELEGRAM_ERROR", retryAfterSeconds: 7 }`

#### Scenario: Buzz unreachable

- **WHEN** the request to buzz fails with a network error whose text contains the key and the token
- **THEN** the error is 502 `TELEGRAM_ERROR` "Could not reach Telegram." and contains neither

### Requirement: Buzz key required

The system SHALL send nothing when `NOTIFY_API_KEY` is empty or `disabled`, failing with 503 `NOT_CONFIGURED`; the webhook logs it and still answers 200.

#### Scenario: Key disabled

- **WHEN** `NOTIFY_API_KEY` is `disabled` and the bot sends a message
- **THEN** no request is made and the send fails with 503 `NOT_CONFIGURED`
