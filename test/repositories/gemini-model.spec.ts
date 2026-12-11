import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InMemoryStateRepository } from '../../src/common/testing/fakes.ts'
import { isModelProblem, listModels, rankModels } from '../../src/lib/gemini.ts'
import {
  GEMINI_MODEL_KEY,
  GeminiExampleRepository,
  MODEL_REFRESH_MS,
  type SavedGeminiModel
} from '../../src/repositories/gemini-example.repository.ts'
import { ErrorCode, err } from '../../src/common/http/error-code.ts'
import { word } from '../helpers.ts'

const creds = { apiKey: 'secret-gemini-key', model: 'gemini-fallback' }
const NOW = Date.parse('2026-12-11T08:00:00.000Z')
const LIST = [
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite-preview-11-2026',
  'gemini-flash-lite-latest',
  'gemini-3.5-pro',
  'gemini-3.5-flash-tts',
  'gemini-2.0-flash-001'
]

const listBody = (names: string[]) =>
  JSON.stringify({ models: names.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) })
const example = () =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"en":"I see it.","vi":"Tôi thấy nó."}' }] } }] }))
const status = (code: number, body = '{}') => new Response(body, { status: code })

/** A fake Gemini: the model list, and an answer per model (404 for any other). Records which models were asked. */
function fakeGemini(answers: Record<string, () => Response>, list: () => Response = () => new Response(listBody(LIST))) {
  const asked: string[] = []
  let lists = 0
  const f = vi.fn(async (url: string) => {
    if (url.endsWith('/models?pageSize=1000')) {
      lists += 1
      return list()
    }
    const model = decodeURIComponent(/models\/([^:/]+):generateContent$/.exec(url)?.[1] ?? '')
    asked.push(model)
    return (answers[model] ?? (() => status(404, '{"error":{"status":"NOT_FOUND"}}')))()
  })
  vi.stubGlobal('fetch', f)
  return { asked, lists: () => lists }
}

let state: InMemoryStateRepository
let now = NOW
const repo = () => new GeminiExampleRepository(creds, state, () => now)
const saved = () => state.get<SavedGeminiModel>(GEMINI_MODEL_KEY)

beforeEach(() => {
  state = new InMemoryStateRepository()
  now = NOW
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('rankModels', () => {
  it('keeps stable Flash-Lite then Flash models, newest first, then GEMINI_MODEL', () => {
    expect(rankModels(LIST, 'gemini-fallback')).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-3-flash-lite',
      'gemini-2.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-fallback'
    ])
  })

  it('orders versions as numbers and does not repeat GEMINI_MODEL', () => {
    expect(rankModels(['gemini-10-flash-lite', 'gemini-9.5-flash-lite'], 'gemini-9.5-flash-lite')).toEqual([
      'gemini-10-flash-lite',
      'gemini-9.5-flash-lite'
    ])
    expect(rankModels([], '  ')).toEqual([])
  })
})

describe('listModels', () => {
  it('lists only text models, without the prefix, with the key in a header', async () => {
    const f = vi.fn(async () =>
      new Response(
        JSON.stringify({
          models: [
            { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent', 'countTokens'] },
            { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] }
          ]
        })
      )
    )
    vi.stubGlobal('fetch', f)
    expect(await listModels(creds)).toEqual(['gemini-3.5-flash-lite'])
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000')
    expect(init.headers).toMatchObject({ 'x-goog-api-key': creds.apiKey })
  })

  it('a wrong key is unauthorized', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => status(400, '{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}')))
    expect((await listModels(creds).catch((e) => e)).extra).toMatchObject({ reason: 'unauthorized' })
  })
})

describe('isModelProblem', () => {
  const e = (extra: Record<string, unknown>) => err(502, ErrorCode.GEMINI_ERROR, 'x', extra)
  it.each([
    [{ reason: 'model_not_found' }, true],
    [{ reason: 'rate_limited' }, true],
    [{ reason: 'timeout' }, true],
    [{ reason: 'unreachable' }, true],
    [{ reason: 'http_error', upstreamStatus: 503 }, true],
    [{ reason: 'http_error', upstreamStatus: 400 }, false],
    [{ reason: 'unauthorized' }, false],
    [{ reason: 'invalid_response' }, false]
  ])('%j → %s', (extra, expected) => {
    expect(isModelProblem(e(extra))).toBe(expected)
  })

  it('other errors are not', () => {
    expect(isModelProblem(new Error('x'))).toBe(false)
  })
})

describe('GeminiExampleRepository model choice', () => {
  it('uses the newest model and saves it with the ranked list', async () => {
    const g = fakeGemini({ 'gemini-3.5-flash-lite': example })
    expect(await repo().generate(word('see'))).toEqual({ en: 'I see it.', vi: 'Tôi thấy nó.' })
    expect(g.asked).toEqual(['gemini-3.5-flash-lite'])
    expect(await saved()).toEqual({
      model: 'gemini-3.5-flash-lite',
      candidates: ['gemini-3.5-flash-lite', 'gemini-3-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3.5-flash', 'gemini-fallback'],
      discoveredAt: '2026-12-11T08:00:00.000Z'
    })
  })

  it.each([
    ['404', () => status(404)],
    ['429', () => status(429, '{"error":{"status":"RESOURCE_EXHAUSTED"}}')],
    ['503', () => status(503)],
    ['a timeout', () => { throw new DOMException('t', 'TimeoutError') }]
  ])('falls back to the next model on %s and saves the one that answered', async (_name, failure) => {
    const g = fakeGemini({ 'gemini-3.5-flash-lite': failure, 'gemini-3-flash-lite': example })
    expect(await repo().generate(word('see'))).toEqual({ en: 'I see it.', vi: 'Tôi thấy nó.' })
    expect(g.asked).toEqual(['gemini-3.5-flash-lite', 'gemini-3-flash-lite'])
    expect((await saved())?.model).toBe('gemini-3-flash-lite')
  })

  it('reuses the saved model without listing again within a day', async () => {
    fakeGemini({ 'gemini-3.5-flash-lite': () => status(429), 'gemini-3-flash-lite': example })
    await repo().generate(word('see'))
    now = NOW + MODEL_REFRESH_MS - 1
    const g = fakeGemini({ 'gemini-3.5-flash-lite': example, 'gemini-3-flash-lite': example })
    await repo().generate(word('see'))
    expect(g.lists()).toBe(0)
    expect(g.asked).toEqual(['gemini-3-flash-lite'])
  })

  it('after a day lists again and goes back to the newest model', async () => {
    fakeGemini({ 'gemini-3.5-flash-lite': () => status(429), 'gemini-3-flash-lite': example })
    await repo().generate(word('see'))
    now = NOW + MODEL_REFRESH_MS
    const g = fakeGemini(
      { 'gemini-4-flash-lite': example },
      () => new Response(listBody(['gemini-4-flash-lite', ...LIST]))
    )
    await repo().generate(word('see'))
    expect(g.lists()).toBe(1)
    expect(g.asked).toEqual(['gemini-4-flash-lite'])
    expect(await saved()).toMatchObject({ model: 'gemini-4-flash-lite', discoveredAt: new Date(now).toISOString() })
  })

  it('tries at most 3 models, then fails with the last model problem', async () => {
    const g = fakeGemini({})
    const error = await repo().generate(word('see')).catch((e) => e)
    expect(error).toMatchObject({ code: 'GEMINI_ERROR', extra: { reason: 'model_not_found' } })
    expect(g.asked).toEqual(['gemini-3.5-flash-lite', 'gemini-3-flash-lite', 'gemini-2.5-flash-lite'])
    expect(await saved()).toBeNull()
  })

  it('a wrong key fails at once, without trying other models', async () => {
    const g = fakeGemini({ 'gemini-3.5-flash-lite': () => status(400, '{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}') })
    const error = await repo().generate(word('see')).catch((e) => e)
    expect(error.extra).toMatchObject({ reason: 'unauthorized' })
    expect(g.asked).toEqual(['gemini-3.5-flash-lite'])
  })

  it('a wrong key while listing fails at once', async () => {
    const g = fakeGemini({}, () => status(400, '{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}'))
    expect((await repo().generate(word('see')).catch((e) => e)).extra).toMatchObject({ reason: 'unauthorized' })
    expect(g.asked).toEqual([])
  })

  it('when the list cannot be read, uses GEMINI_MODEL and asks for the list again next time', async () => {
    const g = fakeGemini({ 'gemini-fallback': example }, () => status(503))
    expect(await repo().generate(word('see'))).toEqual({ en: 'I see it.', vi: 'Tôi thấy nó.' })
    expect(g.asked).toEqual(['gemini-fallback'])
    expect(await saved()).toEqual({ model: 'gemini-fallback', candidates: ['gemini-fallback'], discoveredAt: '' })
    await repo().generate(word('see'))
    expect(g.lists()).toBe(2)
  })

  it('writes the saved model only when it changes', async () => {
    fakeGemini({ 'gemini-3.5-flash-lite': example })
    const set = vi.spyOn(state, 'set')
    await repo().generate(word('a'))
    await repo().generate(word('b'))
    expect(set).toHaveBeenCalledTimes(1)
  })

  it('checkConnection reports the model tried first and the ranked list, generating nothing', async () => {
    const f = vi.fn(async (url: string) =>
      url.includes('?pageSize=')
        ? new Response(listBody(LIST))
        : new Response(JSON.stringify({ name: 'models/gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash-Lite' }))
    )
    vi.stubGlobal('fetch', f)
    expect(await repo().checkConnection()).toEqual({
      model: 'gemini-3.5-flash-lite',
      displayName: 'Gemini 3.5 Flash-Lite',
      candidates: ['gemini-3.5-flash-lite', 'gemini-3-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3.5-flash', 'gemini-fallback'],
      discoveredAt: '2026-12-11T08:00:00.000Z'
    })
    expect(f.mock.calls.map(([u]) => u).some((u) => String(u).includes(':generateContent'))).toBe(false)
  })
})
