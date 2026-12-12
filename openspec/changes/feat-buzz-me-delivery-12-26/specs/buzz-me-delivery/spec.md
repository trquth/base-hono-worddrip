# Spec Delta

## Purpose

Send the bot's Telegram messages and word cards through buzz's owner-chat route, so no chat id is part of any outbound request.

## ADDED Requirements

### Requirement: Messages go through buzz's owner-chat route

The system SHALL send every bot message as MarkdownV2 to buzz's `POST /notify/telegram/me` with `Authorization: Bearer <NOTIFY_API_KEY>`, Worddrip's bot token in the body, the picture as `photoUrl` with the text as its caption, and every keyboard row as `{ text, callbackData }` buttons, and SHALL NOT send a chat id.

#### Scenario: Word card with a picture

- **WHEN** `POST /telegram/webhook` receives `start_learning` for a selected lesson whose next word has a picture
- **THEN** buzz receives one request at `/notify/telegram/me` with `parseMode` `MarkdownV2`, `photoUrl` set to the picture and the card's buttons
- **AND** the request body has no `chatId`
- **AND** the webhook answers 200 with `{ handled: true }`

#### Scenario: Scheduled word

- **WHEN** `POST /words/send` is called with the bearer `API_KEY`
- **THEN** the card is sent through `/notify/telegram/me` without a chat id and the answer is `{ status: "sent", word }`

#### Scenario: Button presses still answered directly

- **WHEN** a button is pressed
- **THEN** `answerCallbackQuery` is called on the Bot API directly, not through buzz

### Requirement: Incoming updates still limited to TELEGRAM_CHAT_ID

The system SHALL keep serving only the chat in `TELEGRAM_CHAT_ID` for incoming updates and keep per-chat state under that id, and SHALL acknowledge and ignore updates from any other chat without sending anything.

#### Scenario: Other chat

- **WHEN** `POST /telegram/webhook` receives a message from a chat that is not `TELEGRAM_CHAT_ID`
- **THEN** the webhook answers 200 with `{ handled: false }` and buzz receives no request

### Requirement: Buzz failures

The system SHALL turn any buzz failure into 502 `TELEGRAM_ERROR` "Could not reach Telegram." carrying `upstreamStatus`, `upstreamCode` only when it matches `^[A-Z_]{1,40}$`, and `retryAfterSeconds` when buzz sends one, and SHALL never put the bot token or the buzz key in the error.

#### Scenario: Buzz has no owner chat

- **WHEN** buzz answers 503 with `error.code` `NOT_CONFIGURED`
- **THEN** the error is 502 `TELEGRAM_ERROR` with `{ upstreamStatus: 503, upstreamCode: "NOT_CONFIGURED" }`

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
