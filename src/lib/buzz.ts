import { ErrorCode, err } from '../common/http/error-code.ts'
import { httpRequest } from '../common/http/http-client.ts'
import type { InlineKeyboardButton } from '../models/vocabulary.ts'

/** The buzz notifier (base-hono-buzz) and its NOTIFY_API_KEY. */
export type BuzzCredentials = { baseUrl: string; apiKey: string }

export type BuzzTelegramMessage = {
  botToken: string
  /** MarkdownV2, every dynamic value already escaped by the caller. The caption when `photoUrl` is set. */
  markdown: string
  /** Sends a photo with `markdown` as its caption instead of a text message. */
  photoUrl?: string
  /** Rows of inline buttons; `callback_data` comes back to this Worker's webhook (the bot is ours). */
  keyboard?: InlineKeyboardButton[][]
}

const REQUEST_TIMEOUT_MS = 15_000
const ERROR_MESSAGE = 'Could not reach Telegram.'

type BuzzResponse = {
  success?: boolean
  error?: { code?: unknown; retryAfterSeconds?: unknown }
}

/** Only an error code like `UNAUTHORIZED` is passed on: never free text, which could echo a secret. */
const UPSTREAM_CODE = /^[A-Z_]{1,40}$/

/**
 * Sends one Telegram message (or photo) with our bot through buzz's POST /notify/telegram/me, which always sends to buzz's own owner chat (no chat id is sent).
 * Any failure (unreachable, 401, 422, Telegram rejecting it) is a 502 TELEGRAM_ERROR that never carries the bot token,
 * or the buzz key. When buzz (or a Cloudflare error page in its place) answered, the error carries
 * `upstreamStatus` and, for buzz's own errors, `upstreamCode`; `retryAfterSeconds` is passed on when Telegram rate-limits.
 */
export async function sendTelegramMessage(
  { baseUrl, apiKey }: BuzzCredentials,
  { botToken, markdown, photoUrl, keyboard }: BuzzTelegramMessage
): Promise<void> {
  let body: BuzzResponse | undefined
  let ok = false
  let status = 0
  try {
    const res = await httpRequest<BuzzResponse>(`${baseUrl.replace(/\/+$/, '')}/notify/telegram/me`, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}` },
      json: {
        botToken,
        text: markdown,
        parseMode: 'MarkdownV2',
        ...(photoUrl ? { photoUrl } : {}),
        ...(keyboard && keyboard.length > 0
          ? { buttons: keyboard.map((row) => row.map((b) => ({ text: b.text, callbackData: b.callback_data }))) }
          : {})
      },
      timeoutMs: REQUEST_TIMEOUT_MS,
      lenient: true
    })
    body = res.data
    ok = res.ok
    status = res.status
  } catch {
    throw err(502, ErrorCode.TELEGRAM_ERROR, ERROR_MESSAGE)
  }
  if (ok && body?.success === true) return

  const code = body?.error?.code
  const retryAfter = body?.error?.retryAfterSeconds
  throw err(502, ErrorCode.TELEGRAM_ERROR, ERROR_MESSAGE, {
    upstreamStatus: status,
    ...(typeof code === 'string' && UPSTREAM_CODE.test(code) ? { upstreamCode: code } : {}),
    ...(typeof retryAfter === 'number' ? { retryAfterSeconds: retryAfter } : {})
  })
}
