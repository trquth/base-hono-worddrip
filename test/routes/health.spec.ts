import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../src/app.ts'
import { ErrorCode, err } from '../../src/common/http/error-code.ts'
import { InMemoryVocabularyRepository } from '../../src/common/testing/fakes.ts'
import type { LessonModel } from '../../src/models/vocabulary.ts'
import { makeBot, word } from '../helpers.ts'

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

afterEach(() => vi.unstubAllGlobals())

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

  it('reports ok with the first lesson, its first word and the picture', async () => {
    const res = await check(makeBot(3, { lesson_id_1: [word('alpha'), word('beta')] }))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { data: { durationMs: number } }
    expect(body).toMatchObject({
      success: true,
      data: {
        status: 'ok',
        lessonPages: 3,
        sample: { lessonId: 'lesson_id_1', lessonTitle: 'Lesson 1', word: 'alpha', pictureFound: true }
      }
    })
    expect(body.data.durationMs).toBeGreaterThanOrEqual(0)
  })

  it('reports a missing picture without failing', async () => {
    const bot = makeBot(1, { lesson_id_1: [word('alpha')] })
    bot.vocab.missingPictures.add('alpha')
    expect(await (await check(bot)).json()).toMatchObject({ data: { status: 'ok', sample: { pictureFound: false } } })
  })

  it('reports empty when there are no lessons, or the first lesson has no words', async () => {
    expect(await (await check(makeBot(0))).json()).toMatchObject({ data: { status: 'empty', lessonPages: 0, sample: null } })
    expect(await (await check(makeBot(1))).json()).toMatchObject({
      data: { status: 'empty', lessonPages: 1, sample: { lessonId: 'lesson_id_1', word: null, pictureFound: false } }
    })
  })

  it('answers 502 SUPABASE_ERROR when a read fails', async () => {
    class FailingVocabulary extends InMemoryVocabularyRepository {
      override async getLessonsPaging(): Promise<LessonModel[]> {
        throw err(502, ErrorCode.SUPABASE_ERROR, 'Could not read the vocabulary store.')
      }
    }
    const res = await check({ ...makeBot(1), vocab: new FailingVocabulary() })
    expect(res.status).toBe(502)
    expect(await res.json()).toMatchObject({ error: { code: 'SUPABASE_ERROR', message: 'Could not read the vocabulary store.' } })
  })

  it('with the real repository, a Supabase failure is 502 without the URL or key', async () => {
    const f = vi.fn(async () => new Response('{"message":"bad key SUPABASE-ANON-SECRET"}', { status: 401 }))
    vi.stubGlobal('fetch', f)
    const res = await createApp().request('/health/supabase', { headers: auth }, ENV)
    expect(res.status).toBe(502)
    const text = await res.text()
    expect(JSON.parse(text)).toMatchObject({ error: { code: 'SUPABASE_ERROR' } })
    expect(text).not.toContain('SUPABASE-ANON-SECRET')
    expect(text).not.toContain('secret-ref')
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://secret-ref.supabase.co/rest/v1/rpc/get_lessons_1000_basic_words_paging')
    expect(JSON.parse(init.body as string)).toEqual({ page_number: 1, page_size: 1 })
  })
})
