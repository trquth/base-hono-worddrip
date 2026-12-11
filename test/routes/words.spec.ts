import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../src/app.ts'
import { selectLesson } from '../../src/services/lesson.service.ts'
import { makeBot, word } from '../helpers.ts'

const ENV = {
  TELEGRAM_BOT_TOKEN: '123:tok',
  TELEGRAM_CHAT_ID: '42',
  TELEGRAM_WEBHOOK_SECRET: 'hook-secret',
  API_KEY: 'admin-key-admin-key-admin-key-1234',
  SWAGGER_ENABLED: 'false'
} as unknown as Env

afterEach(() => vi.restoreAllMocks())

const admin = { authorization: `Bearer ${ENV.API_KEY}` }

const botWithWords = () => makeBot(2, { lesson_id_1: [word('alpha'), word('beta'), word('gamma')] })

type Bot = ReturnType<typeof makeBot>
const next = (bot: Bot, headers: Record<string, string> = admin) =>
  createApp({ bot }).request('/words/next', { method: 'POST', headers }, ENV)
const lessonWords = (bot: Bot, query: string, headers: Record<string, string> = admin) =>
  createApp({ bot }).request(`/lessons/${query}`, { headers }, ENV)

describe('auth', () => {
  it.each([
    ['no key', {}],
    ['a wrong key', { authorization: 'Bearer nope' }],
    ['the webhook secret', { 'x-telegram-bot-api-secret-token': 'hook-secret' }]
  ])('both routes answer 401 with %s', async (_name, headers) => {
    const bot = botWithWords()
    for (const res of [await next(bot, headers), await lessonWords(bot, 'lesson_id_1/words', headers)]) {
      expect(res.status).toBe(401)
      expect(await res.json()).toMatchObject({ error: { code: 'UNAUTHORIZED' } })
    }
  })
})

describe('POST /words/next', () => {
  it('answers no-lesson when the chat has not picked a lesson', async () => {
    const res = await next(botWithWords())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ success: true, data: { status: 'no-lesson' } })
  })

  it('gives the next word with picture and example, saves progress, then done', async () => {
    const bot = botWithWords()
    bot.examples.example = { en: 'I see an alpha.', vi: 'Tôi thấy một alpha.' }
    bot.vocab.missingPictures.add('beta')
    await selectLesson(bot.vocab, bot.state, '42', 'lesson_id_1')

    const first = (await (await next(bot)).json()) as { data: Record<string, unknown> }
    expect(first.data).toEqual({
      status: 'word',
      lesson: { id: 'lesson_id_1', title: 'Lesson 1', viTitle: 'Bai 1', sort: 1, totalWord: 3 },
      word: expect.objectContaining({ enWord: 'alpha', category: 'schools' }),
      pictureUrl: 'https://img.test/schools__alpha.png',
      example: { en: 'I see an alpha.', vi: 'Tôi thấy một alpha.' }
    })
    expect(first.data.word).not.toHaveProperty('totalPages')

    expect(await (await next(bot)).json()).toMatchObject({ data: { status: 'word', word: { enWord: 'beta' }, pictureUrl: null } })
    expect(await (await next(bot)).json()).toMatchObject({ data: { word: { enWord: 'gamma' } } })
    expect(await (await next(bot)).json()).toMatchObject({ data: { status: 'done', lesson: { id: 'lesson_id_1' }, total: 3 } })
    expect(bot.chat.sent).toEqual([])
  })

  it('still answers the word with example null when Gemini fails', async () => {
    const bot = botWithWords()
    bot.examples.failWith = new Error('quota')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await selectLesson(bot.vocab, bot.state, '42', 'lesson_id_1')
    const res = await next(bot)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ data: { status: 'word', word: { enWord: 'alpha' }, example: null } })
  })
})

describe('GET /lessons/{lessonId}/words', () => {
  it('returns a page of words with picture URLs and leaves progress alone', async () => {
    const bot = botWithWords()
    bot.vocab.missingPictures.add('beta')
    const res = await lessonWords(bot, 'lesson_id_1/words?page=1&pageSize=2')
    expect(res.status).toBe(200)
    const body = (await res.json()) as { data: { words: Record<string, unknown>[] } }
    expect(body).toMatchObject({
      data: {
        lesson: { id: 'lesson_id_1', title: 'Lesson 1' },
        currentPage: 1,
        totalPages: 2,
        words: [
          { enWord: 'alpha', pictureUrl: 'https://img.test/schools__alpha.png' },
          { enWord: 'beta', pictureUrl: null }
        ]
      }
    })
    expect(body.data.words[0]).not.toHaveProperty('totalPages')
    expect(bot.state.values.size).toBe(0)
    expect(bot.examples.asked).toEqual([])
  })

  it('uses page 1 and 10 words by default, and gives no words past the end', async () => {
    const bot = botWithWords()
    expect(await (await lessonWords(bot, 'lesson_id_1/words')).json()).toMatchObject({ data: { currentPage: 1, totalPages: 1 } })
    expect(await (await lessonWords(bot, 'lesson_id_1/words?page=5')).json()).toMatchObject({ data: { currentPage: 5, words: [] } })
  })

  it('answers 404 NOT_FOUND for an unknown lesson', async () => {
    const res = await lessonWords(botWithWords(), 'nope/words')
    expect(res.status).toBe(404)
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND', message: 'Lesson not found.' } })
  })

  it.each(['lesson_id_1/words?pageSize=21', 'lesson_id_1/words?pageSize=0', 'lesson_id_1/words?page=0', 'lesson_id_1/words?page=x', 'bad.id/words'])(
    '%s is 422 VALIDATION_ERROR',
    async (query) => {
      const res = await lessonWords(botWithWords(), query)
      expect(res.status).toBe(422)
      expect(await res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } })
    }
  )
})
