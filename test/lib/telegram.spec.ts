import { afterEach, describe, expect, it, vi } from 'vitest'
import { answerCallbackQuery, getWebhookInfo, setWebhook } from '../../src/lib/telegram.ts'

const TOKEN = '123456:secret-token'
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

afterEach(() => vi.unstubAllGlobals())

function stubFetch(res: Response | Error) {
  const fetchMock = vi.fn(async () => {
    if (res instanceof Error) throw res
    return res
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('telegram client', () => {
  it('answerCallbackQuery posts the callback query id', async () => {
    const f = stubFetch(json({ ok: true, result: true }))
    await answerCallbackQuery(TOKEN, 'cb1')
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/answerCallbackQuery`)
    expect(JSON.parse(init.body as string)).toEqual({ callback_query_id: 'cb1' })
  })

  it('setWebhook passes the secret token and limits the update types', async () => {
    const f = stubFetch(json({ ok: true, result: true }))
    await setWebhook(TOKEN, 'https://w/telegram/webhook', 's3cret')
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({
      url: 'https://w/telegram/webhook',
      secret_token: 's3cret',
      allowed_updates: ['message', 'callback_query']
    })
  })

  it('getWebhookInfo reads the result with a GET', async () => {
    const f = stubFetch(json({ ok: true, result: { url: 'u', pending_update_count: 2 } }))
    expect(await getWebhookInfo(TOKEN)).toEqual({ url: 'u', pending_update_count: 2 })
    expect((f.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe('GET')
  })

  it.each([
    ['Telegram says not ok', () => json({ ok: false, error_code: 400, description: `bad ${TOKEN}` }, 400)],
    ['the network fails', () => new Error(`connect failed for ${TOKEN}`)],
    ['the body is not JSON', () => new Response('<html>', { status: 502 })]
  ])('%s: a fixed 502 TELEGRAM_ERROR that never contains the token', async (_name, make) => {
    stubFetch(make())
    const error = (await answerCallbackQuery(TOKEN, 'cb1').catch((e: unknown) => e)) as Error
    expect(error).toMatchObject({ status: 502, code: 'TELEGRAM_ERROR', message: 'Could not reach Telegram.' })
    expect(JSON.stringify({ ...error, message: error.message })).not.toContain(TOKEN)
  })

  it('reports retryAfterSeconds on a 429', async () => {
    stubFetch(json({ ok: false, error_code: 429, parameters: { retry_after: 7 } }, 429))
    await expect(answerCallbackQuery(TOKEN, 'cb1')).rejects.toMatchObject({ extra: { retryAfterSeconds: 7 } })
  })
})
