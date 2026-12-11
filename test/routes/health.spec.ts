import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../src/app.ts'
import { ErrorCode, err } from '../../src/common/http/error-code.ts'
import { InMemoryVocabularyRepository } from '../../src/common/testing/fakes.ts'
import { lesson, makeBot, word } from '../helpers.ts'

const ENV = {
  TELEGRAM_BOT_TOKEN: '123:tok',
  TELEGRAM_CHAT_ID: '42',
  TELEGRAM_WEBHOOK_SECRET: 'hook-secret',
  API_KEY: 'api-key-api-key-api-key-api-key-1234',
  SUPABASE_URL: 'https://secret-ref.supabase.co',
  SUPABASE_API_KEY: 'SUPABASE-ANON-SECRET',
  GEMINI_API_KEY: 'disabled',
  SWAGGER_ENABLED: 'false'
} as unknown as Env

const auth = { authorization: `Bearer ${ENV.API_KEY}` }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

type Bot = ReturnType<typeof makeBot>
const check = (bot: Bot, headers: Record<string, string> = auth) => createApp({ bot }).request('/health/supabase', { headers }, ENV)

describe('GET /health/supabase', () => {
  it.each([
    ['no key', {}],
    ['a wrong key', { authorization: 'Bearer nope' }],
    ['the webhook secret', { 'x-telegram-bot-api-secret-token': 'hook-secret' }]
  ])('answers 401 with %s, while /health stays public', async (_name, headers) => {
    const bot = makeBot(1)
    const res = await check(bot, headers)
    expect(res.status).toBe(401)
    expect(await res.json()).toMatchObject({ error: { code: 'UNAUTHORIZED' } })
    expect((await createApp({ bot }).request('/health', {}, ENV)).status).toBe(200)
  })

  it('reports connected with the first lesson, its first word and the picture', async () => {
    const res = await check(makeBot(3, { lesson_id_1: [word('alpha'), word('beta')] }))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { data: { durationMs: number } }
    expect(body).toMatchObject({
      success: true,
      data: {
        status: 'connected',
        empty: false,
        lessonPages: 3,
        sample: { lessonId: 'lesson_id_1', lessonTitle: 'Lesson 1', word: 'alpha', pictureFound: true }
      }
    })
    expect(body.data.durationMs).toBeGreaterThanOrEqual(0)
  })

  it('reports a missing picture without failing', async () => {
    const bot = makeBot(1, { lesson_id_1: [word('alpha')] })
    bot.vocab.missingPictures.add('alpha')
    expect(await (await check(bot)).json()).toMatchObject({ data: { status: 'connected', empty: false, sample: { pictureFound: false } } })
  })

  it('reports connected but empty when there are no lessons, or the first lesson has no words', async () => {
    expect(await (await check(makeBot(0))).json()).toMatchObject({ data: { status: 'connected', empty: true, lessonPages: 0, sample: null } })
    expect(await (await check(makeBot(1))).json()).toMatchObject({
      data: { status: 'connected', empty: true, lessonPages: 1, sample: { lessonId: 'lesson_id_1', word: null, pictureFound: false } }
    })
  })

  it.each([
    ['lessons', 'getLessonsPaging'],
    ['words', 'getWordsPaging']
  ] as const)('a failed %s read is 503 with status error, the step, reason and hint', async (step, method) => {
    const vocab = new InMemoryVocabularyRepository([lesson(1)], { lesson_id_1: [word('alpha')] })
    vi.spyOn(vocab, method).mockRejectedValue(
      err(502, ErrorCode.SUPABASE_ERROR, 'Could not read the vocabulary store.', { reason: 'unauthorized', upstreamStatus: 401 })
    )
    const res = await check({ ...makeBot(), vocab })
    expect(res.status).toBe(503)
    const body = (await res.json()) as { error: { durationMs: number } }
    expect(body).toMatchObject({
      success: false,
      error: {
        code: 'SUPABASE_ERROR',
        message: 'Could not connect to Supabase.',
        status: 'error',
        step,
        reason: 'unauthorized',
        hint: "Check SUPABASE_API_KEY (the project's anon key).",
        upstreamStatus: 401
      }
    })
    expect(body.error.durationMs).toBeGreaterThanOrEqual(0)
  })

  it('with the real repository, a missing function is 503 not_found without the URL or key', async () => {
    const f = vi.fn(async () => new Response('{"code":"PGRST202","message":"no function, key SUPABASE-ANON-SECRET"}', { status: 404 }))
    vi.stubGlobal('fetch', f)
    const res = await createApp().request('/health/supabase', { headers: auth }, ENV)
    expect(res.status).toBe(503)
    const text = await res.text()
    expect(JSON.parse(text)).toMatchObject({
      error: { code: 'SUPABASE_ERROR', status: 'error', step: 'lessons', reason: 'not_found', upstreamStatus: 404, upstreamCode: 'PGRST202' }
    })
    expect(text).not.toContain('SUPABASE-ANON-SECRET')
    expect(text).not.toContain('secret-ref')
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://secret-ref.supabase.co/rest/v1/rpc/get_lessons_1000_basic_words_paging')
    expect(JSON.parse(init.body as string)).toEqual({ page_number: 1, page_size: 1 })
  })

  it('without SUPABASE_URL it is 503 not_configured and calls nothing', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const res = await createApp().request('/health/supabase', { headers: auth }, { ...ENV, SUPABASE_URL: '' } as unknown as Env)
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ error: { reason: 'not_configured', hint: 'Set SUPABASE_URL and SUPABASE_API_KEY.' } })
    expect(f).not.toHaveBeenCalled()
  })
})

describe('GET /health/gemini', () => {
  const gemini = (bot: Bot, headers: Record<string, string> = auth) => createApp({ bot }).request('/health/gemini', { headers }, ENV)

  it.each([
    ['no key', {}],
    ['a wrong key', { authorization: 'Bearer nope' }],
    ['the webhook secret', { 'x-telegram-bot-api-secret-token': 'hook-secret' }]
  ])('answers 401 with %s', async (_name, headers) => {
    const res = await gemini(makeBot(), headers)
    expect(res.status).toBe(401)
    expect(await res.json()).toMatchObject({ error: { code: 'UNAUTHORIZED' } })
  })

  it('reports connected with the model', async () => {
    const res = await gemini(makeBot())
    expect(res.status).toBe(200)
    const body = (await res.json()) as { data: { durationMs: number } }
    expect(body).toMatchObject({ success: true, data: { status: 'connected', model: 'fake-model', displayName: 'Fake model' } })
    expect(body.data.durationMs).toBeGreaterThanOrEqual(0)
  })

  it('a failure is 503 GEMINI_ERROR with status error, reason, hint and the upstream code', async () => {
    const bot = makeBot()
    bot.examples.checkFailWith = err(502, ErrorCode.GEMINI_ERROR, 'Could not reach Gemini.', {
      reason: 'unauthorized',
      upstreamStatus: 400,
      upstreamCode: 'API_KEY_INVALID'
    })
    const res = await gemini(bot)
    expect(res.status).toBe(503)
    const body = (await res.json()) as { error: { durationMs: number } }
    expect(body).toMatchObject({
      success: false,
      error: {
        code: 'GEMINI_ERROR',
        message: 'Could not connect to Gemini.',
        status: 'error',
        reason: 'unauthorized',
        hint: 'Check GEMINI_API_KEY (a key from Google AI Studio).',
        upstreamStatus: 400,
        upstreamCode: 'API_KEY_INVALID'
      }
    })
    expect(body.error.durationMs).toBeGreaterThanOrEqual(0)
  })

  it('Gemini turned off is 503 NOT_CONFIGURED', async () => {
    const bot = makeBot()
    bot.examples.connection = null
    const res = await gemini(bot)
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_CONFIGURED', message: 'Gemini is not configured.', status: 'error' } })
  })

  it('an unexpected error stays a 500', async () => {
    const bot = makeBot()
    bot.examples.checkFailWith = new Error('boom')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await gemini(bot)).status).toBe(500)
  })

  it('with the real repository, never shows the key or URL', async () => {
    const kv = { get: async () => null, put: async () => {} }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":{"status":"INVALID_ARGUMENT","message":"key GEMINI-SECRET bad"}}', { status: 400 })))
    const res = await createApp().request('/health/gemini', { headers: auth }, { ...ENV, GEMINI_API_KEY: 'GEMINI-SECRET', GEMINI_MODEL: 'm', STATE: kv } as unknown as Env)
    expect(res.status).toBe(503)
    const text = await res.text()
    expect(JSON.parse(text)).toMatchObject({ error: { code: 'GEMINI_ERROR', reason: 'http_error', upstreamStatus: 400, upstreamCode: 'INVALID_ARGUMENT' } })
    expect(text).not.toMatch(/GEMINI-SECRET|googleapis/)
  })
})
