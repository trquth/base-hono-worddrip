import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '../../src/common/http/error-code.ts'
import { sendTelegramMessage } from '../../src/lib/buzz.ts'
import { TelegramChatRepository } from '../../src/repositories/telegram-chat.repository.ts'

const buzz = { baseUrl: 'https://buzz.example.dev/', apiKey: 'BUZZ-SECRET-KEY' }
const message = { botToken: '123456:SECRET-TOKEN', markdown: '*hi*' }
const SECRETS = ['BUZZ-SECRET-KEY', 'SECRET-TOKEN']

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const sent = { success: true, data: { sent: true, messageId: 42 }, message: 'OK', timestamp: 't' }
const failure = (code: string, extra: Record<string, unknown> = {}) => ({
  success: false,
  error: { code, message: 'x', ...extra },
  timestamp: 't'
})

function stubFetch(respond: () => Response) {
  const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => respond())
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const bodyOf = (f: ReturnType<typeof stubFetch>, call = 0) => JSON.parse(String(f.mock.calls[call]![1]!.body))

afterEach(() => vi.unstubAllGlobals())

async function failureOf(promise: Promise<unknown>): Promise<AppError> {
  const error = (await promise.catch((e: unknown) => e)) as AppError
  expect(error).toBeInstanceOf(AppError)
  expect(error.status).toBe(502)
  expect(error.code).toBe('TELEGRAM_ERROR')
  expect(error.message).toBe('Could not reach Telegram.')
  const text = JSON.stringify([error.message, error.extra])
  for (const secret of SECRETS) expect(text).not.toContain(secret)
  return error
}

describe('sendTelegramMessage', () => {
  it('posts MarkdownV2 with the bearer key to /notify/telegram/me, without buttons or photo by default', async () => {
    const f = stubFetch(() => json(sent))
    await sendTelegramMessage(buzz, message)
    const [url, init] = f.mock.calls[0]!
    expect(String(url)).toBe('https://buzz.example.dev/notify/telegram/me')
    expect(init!.method).toBe('POST')
    expect((init!.headers as Record<string, string>).authorization).toBe('Bearer BUZZ-SECRET-KEY')
    expect(bodyOf(f)).toEqual({ botToken: '123456:SECRET-TOKEN', text: '*hi*', parseMode: 'MarkdownV2' })
  })

  it('sends a photo with the text as its caption', async () => {
    const f = stubFetch(() => json(sent))
    await sendTelegramMessage(buzz, { ...message, photoUrl: 'https://img.example/x.png' })
    expect(bodyOf(f)).toMatchObject({ text: '*hi*', photoUrl: 'https://img.example/x.png' })
  })

  it('keeps every keyboard row as callbackData buttons', async () => {
    const f = stubFetch(() => json(sent))
    await sendTelegramMessage(buzz, {
      ...message,
      keyboard: [
        [
          { text: 'Lesson 1', callback_data: 'lesson_1' },
          { text: 'Lesson 2', callback_data: 'lesson_2' }
        ],
        [{ text: 'Next', callback_data: 'lesson_next_page' }]
      ]
    })
    expect(bodyOf(f).buttons).toEqual([
      [
        { text: 'Lesson 1', callbackData: 'lesson_1' },
        { text: 'Lesson 2', callbackData: 'lesson_2' }
      ],
      [{ text: 'Next', callbackData: 'lesson_next_page' }]
    ])
  })

  it('passes on retryAfterSeconds when Telegram rate-limits', async () => {
    stubFetch(() => json(failure('TELEGRAM_ERROR', { retryAfterSeconds: 7 }), 502))
    const error = await failureOf(sendTelegramMessage(buzz, message))
    expect(error.extra).toEqual({ upstreamStatus: 502, upstreamCode: 'TELEGRAM_ERROR', retryAfterSeconds: 7 })
  })

  it.each([
    ['a wrong key (401)', () => json(failure('UNAUTHORIZED'), 401), { upstreamStatus: 401, upstreamCode: 'UNAUTHORIZED' }],
    ['a rejected body (422)', () => json(failure('VALIDATION_ERROR'), 422), { upstreamStatus: 422, upstreamCode: 'VALIDATION_ERROR' }],
    ['a 200 without success', () => json({ success: false }), { upstreamStatus: 200 }],
    // What a Worker gets instead of buzz's JSON when Cloudflare refuses the fetch (error 1042).
    ['a Cloudflare error page (403)', () => new Response('<html>error code: 1042</html>', { status: 403 }), { upstreamStatus: 403 }]
  ])('maps %s to TELEGRAM_ERROR with what buzz answered and no secret', async (_name, respond, extra) => {
    stubFetch(respond)
    const error = await failureOf(sendTelegramMessage(buzz, message))
    expect(error.extra).toEqual(extra)
  })

  it('maps buzz having no owner chat (503 NOT_CONFIGURED) to 502 TELEGRAM_ERROR with its code', async () => {
    stubFetch(() => json(failure('NOT_CONFIGURED'), 503))
    const error = await failureOf(sendTelegramMessage(buzz, message))
    expect(error).toMatchObject({ status: 502, code: 'TELEGRAM_ERROR' })
    expect(error.extra).toEqual({ upstreamStatus: 503, upstreamCode: 'NOT_CONFIGURED' })
  })

  it('passes on only a code-like error.code, never free text', async () => {
    stubFetch(() => json(failure('bad token 123456:SECRET-TOKEN for chat 1009876'), 502))
    const error = await failureOf(sendTelegramMessage(buzz, message))
    expect(error.extra).toEqual({ upstreamStatus: 502 })
  })

  it('maps buzz being unreachable to TELEGRAM_ERROR without any secret', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('connect failed: Bearer BUZZ-SECRET-KEY 123456:SECRET-TOKEN 1009876')
    })
    const error = await failureOf(sendTelegramMessage(buzz, message))
    expect(error.extra).toEqual({})
  })
})

describe('TelegramChatRepository', () => {
  const repo = new TelegramChatRepository('123456:SECRET-TOKEN', buzz)
  const keyboard = [[{ text: 'Next', callback_data: 'next_word' }]]

  it('sends text through buzz with our bot and no chat id', async () => {
    const f = stubFetch(() => json(sent))
    await repo.sendText('*x*', { keyboard })
    expect(bodyOf(f)).toEqual({
      botToken: '123456:SECRET-TOKEN',
      text: '*x*',
      parseMode: 'MarkdownV2',
      buttons: [[{ text: 'Next', callbackData: 'next_word' }]]
    })
  })

  it('sends a photo card through buzz', async () => {
    const f = stubFetch(() => json(sent))
    await repo.sendPhoto('https://img.example/x.png', '*x*', { keyboard })
    expect(bodyOf(f)).toMatchObject({ photoUrl: 'https://img.example/x.png', text: '*x*', parseMode: 'MarkdownV2' })
  })

  it('answers a pressed button directly with the Bot API', async () => {
    const f = stubFetch(() => json({ ok: true, result: true }))
    await repo.ackCallback('cb1')
    expect(String(f.mock.calls[0]![0])).toBe('https://api.telegram.org/bot123456:SECRET-TOKEN/answerCallbackQuery')
  })

  it.each(['', '  ', 'disabled'])('without a buzz key (%j) sends nothing: 503 NOT_CONFIGURED', async (apiKey) => {
    const f = stubFetch(() => json(sent))
    const unconfigured = new TelegramChatRepository('123456:SECRET-TOKEN', { ...buzz, apiKey })
    await expect(unconfigured.sendText('x')).rejects.toMatchObject({ status: 503, code: 'NOT_CONFIGURED' })
    await expect(unconfigured.sendPhoto('https://img.example/x.png', 'x')).rejects.toMatchObject({
      status: 503,
      code: 'NOT_CONFIGURED'
    })
    expect(f).not.toHaveBeenCalled()
  })
})
