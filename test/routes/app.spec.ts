import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../src/app.ts'
import { makeBot } from '../helpers.ts'

const ENV = {
  TELEGRAM_BOT_TOKEN: '123:tok',
  TELEGRAM_CHAT_ID: '42',
  TELEGRAM_WEBHOOK_SECRET: 'hook-secret',
  API_KEY: 'admin-key-admin-key-admin-key-1234',
  SWAGGER_ENABLED: 'false'
} as unknown as Env

const update = { update_id: 1, message: { chat: { id: 42 }, text: '/all_lessons' } }
const post = (app: ReturnType<typeof createApp>, path: string, headers: Record<string, string>, body: unknown = update, env = ENV) =>
  app.request(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } }, env)

afterEach(() => vi.unstubAllGlobals())

describe('health and unknown routes', () => {
  const app = createApp({ bot: makeBot() })

  it('/ and /health are public', async () => {
    for (const path of ['/', '/health']) {
      const res = await app.request(path, {}, ENV)
      expect(res.status).toBe(200)
      expect(await res.json()).toMatchObject({ success: true, data: { status: 'ok' } })
    }
  })

  it('an unknown path is 404 NOT_FOUND', async () => {
    const res = await app.request('/nope', {}, ENV)
    expect(res.status).toBe(404)
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } })
  })

  it('the docs are off unless SWAGGER_ENABLED is true', async () => {
    expect((await app.request('/docs-json', {}, ENV)).status).toBe(404)
  })

  it("the docs page uses Swagger's default icon, not the app's", async () => {
    const res = await app.request('http://localhost/docs', {}, { ...ENV, SWAGGER_ENABLED: 'true' } as Env)
    expect(res.status).toBe(200)
    const page = await res.text()
    expect(page).toContain('<link rel="icon" type="image/png" sizes="32x32" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist/favicon-32x32.png" />')
    expect(page).toContain('url: "/docs-json"')
    expect(page).toContain('<div id="swagger-ui"></div>')
    expect(page).not.toContain('/favicon.')
  })
})

describe('POST /telegram/webhook', () => {
  const secret = { 'x-telegram-bot-api-secret-token': 'hook-secret' }

  it('answers the update from the configured chat', async () => {
    const bot = makeBot(3)
    const res = await post(createApp({ bot }), '/telegram/webhook', secret)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ success: true, data: { handled: true } })
    expect(bot.chat.sent).toHaveLength(1)
  })

  it('acknowledges but ignores another chat', async () => {
    const bot = makeBot(3)
    const res = await post(createApp({ bot }), '/telegram/webhook', secret, { ...update, message: { chat: { id: 7 }, text: '/all_lessons' } })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ data: { handled: false } })
    expect(bot.chat.sent).toEqual([])
  })

  it('rejects a missing or wrong secret with the same 401, before reading the body', async () => {
    const bot = makeBot(3)
    const app = createApp({ bot })
    for (const headers of [{}, { 'x-telegram-bot-api-secret-token': 'wrong' }, { authorization: `Bearer ${ENV.API_KEY}` }] as Record<string, string>[]) {
      const res = await post(app, '/telegram/webhook', headers, { junk: true })
      expect(res.status).toBe(401)
      expect(await res.json()).toMatchObject({ error: { code: 'UNAUTHORIZED' } })
    }
    expect(bot.chat.sent).toEqual([])
  })

  it('fails closed when the server secret is empty or unset', async () => {
    for (const e of [{ TELEGRAM_WEBHOOK_SECRET: '' }, {}] as unknown as Env[]) {
      expect((await post(createApp({ bot: makeBot(1) }), '/telegram/webhook', { 'x-telegram-bot-api-secret-token': '' }, update, e)).status).toBe(401)
    }
  })

  it('a malformed update is 422', async () => {
    const res = await post(createApp({ bot: makeBot() }), '/telegram/webhook', secret, { update_id: 'x' })
    expect(res.status).toBe(422)
    expect(await res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } })
  })

  it('still answers 200 when the bot fails, so Telegram does not redeliver', async () => {
    const bot = makeBot(3)
    bot.vocab.getLessonsPaging = async () => {
      throw new Error('store down')
    }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await post(createApp({ bot }), '/telegram/webhook', secret)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ data: { handled: false } })
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })
})

describe('admin webhook routes', () => {
  const admin = { authorization: `Bearer ${ENV.API_KEY}` }

  it('need the bearer key (the webhook secret does not open them)', async () => {
    const app = createApp({ bot: makeBot() })
    expect((await post(app, '/telegram/webhook/set', {}, {})).status).toBe(401)
    expect((await post(app, '/telegram/webhook/set', { 'x-telegram-bot-api-secret-token': 'hook-secret' }, {})).status).toBe(401)
    expect((await app.request('/telegram/webhook/info', {}, ENV)).status).toBe(401)
    expect((await post(app, '/telegram/webhook/set', {}, {}, { API_KEY: '' } as unknown as Env)).status).toBe(401)
  })

  it('set registers this Worker URL with the secret token', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: true })))
    vi.stubGlobal('fetch', f)
    const res = await createApp({ bot: makeBot() }).request(
      'https://worker.example.com/telegram/webhook/set',
      { method: 'POST', headers: admin },
      ENV
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ data: { url: 'https://worker.example.com/telegram/webhook' } })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.telegram.org/bot123:tok/setWebhook')
    expect(JSON.parse(init.body as string)).toMatchObject({ url: 'https://worker.example.com/telegram/webhook', secret_token: 'hook-secret' })
  })

  it('set takes an explicit https url and rejects others', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: true })))
    vi.stubGlobal('fetch', f)
    const app = createApp({ bot: makeBot() })
    const ok = await post(app, '/telegram/webhook/set', admin, { url: 'https://other.example.com/hook' })
    expect(await ok.json()).toMatchObject({ data: { url: 'https://other.example.com/hook' } })
    expect((await post(app, '/telegram/webhook/set', admin, { url: 'http://insecure.example.com' })).status).toBe(422)
  })

  it('set answers 502 TELEGRAM_ERROR when Telegram refuses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, error_code: 400 }), { status: 400 })))
    const res = await post(createApp({ bot: makeBot() }), '/telegram/webhook/set', admin, {})
    expect(res.status).toBe(502)
    expect(await res.json()).toMatchObject({ error: { code: 'TELEGRAM_ERROR' } })
  })

  it('info reports the webhook state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { url: 'https://w', pending_update_count: 1, last_error_message: 'boom' } })))
    )
    const res = await createApp({ bot: makeBot() }).request('/telegram/webhook/info', { headers: admin }, ENV)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ data: { url: 'https://w', pendingUpdateCount: 1, lastErrorMessage: 'boom' } })
  })
})
