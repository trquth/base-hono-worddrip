import { ErrorCode, err } from '../common/http/error-code.ts'
import { httpRequest } from '../common/http/http-client.ts'
import type { InlineKeyboardButton } from '../models/vocabulary.ts'

const REQUEST_TIMEOUT_MS = 10_000
const ERROR_MESSAGE = 'Could not reach Telegram.'

type TelegramResponse<T> = { ok?: boolean; result?: T; error_code?: number; parameters?: { retry_after?: number } }

export type SendOptions = {
  parseMode?: 'MarkdownV2' | 'HTML'
  keyboard?: InlineKeyboardButton[][]
}

export type WebhookInfo = {
  url: string
  pending_update_count: number
  last_error_date?: number
  last_error_message?: string
}

/**
 * One Bot API call. The token is part of the URL, so any failure becomes the same fixed 502 `TELEGRAM_ERROR`
 * whose message and fields never contain it (a 429 adds `retryAfterSeconds`).
 */
async function call<T>(botToken: string, method: string, json?: Record<string, unknown>): Promise<T> {
  let body: TelegramResponse<T>
  try {
    const res = await httpRequest<TelegramResponse<T>>(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: json ? 'POST' : 'GET',
      ...(json ? { json } : {}),
      timeoutMs: REQUEST_TIMEOUT_MS
    })
    body = res.data
  } catch {
    throw err(502, ErrorCode.TELEGRAM_ERROR, ERROR_MESSAGE)
  }
  if (body?.ok === true) return body.result as T
  const retryAfter = body?.error_code === 429 ? body.parameters?.retry_after : undefined
  throw err(502, ErrorCode.TELEGRAM_ERROR, ERROR_MESSAGE, typeof retryAfter === 'number' ? { retryAfterSeconds: retryAfter } : undefined)
}

const markup = (o: SendOptions) => ({
  ...(o.parseMode ? { parse_mode: o.parseMode } : {}),
  ...(o.keyboard ? { reply_markup: { inline_keyboard: o.keyboard } } : {})
})

// https://core.telegram.org/bots/api#sendmessage
export function sendMessage(botToken: string, chatId: string, text: string, options: SendOptions = {}): Promise<unknown> {
  return call(botToken, 'sendMessage', { chat_id: chatId, text, ...markup(options) })
}

// https://core.telegram.org/bots/api#sendphoto
export function sendPhoto(botToken: string, chatId: string, photoUrl: string, caption: string, options: SendOptions = {}): Promise<unknown> {
  return call(botToken, 'sendPhoto', { chat_id: chatId, photo: photoUrl, caption, ...markup(options) })
}

// https://core.telegram.org/bots/api#answercallbackquery (stops the button's loading spinner)
export function answerCallbackQuery(botToken: string, callbackQueryId: string): Promise<unknown> {
  return call(botToken, 'answerCallbackQuery', { callback_query_id: callbackQueryId })
}

// https://core.telegram.org/bots/api#setwebhook
export function setWebhook(botToken: string, url: string, secretToken: string): Promise<unknown> {
  return call(botToken, 'setWebhook', { url, secret_token: secretToken, allowed_updates: ['message', 'callback_query'] })
}

// https://core.telegram.org/bots/api#getwebhookinfo
export function getWebhookInfo(botToken: string): Promise<WebhookInfo> {
  return call<WebhookInfo>(botToken, 'getWebhookInfo')
}

/** Escapes text for MarkdownV2 (`_ * [ ] ( ) ~ ` > # + - = | { } . !` and `\`). */
export function escapeMarkdownV2(text: string): string {
  return text.replace(/([_*[\]()~`>#+=|{}.!\\-])/g, '\\$1')
}
