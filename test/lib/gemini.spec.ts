import { afterEach, describe, expect, it, vi } from 'vitest'
import { examplePrompt, generateExample, getModel } from '../../src/lib/gemini.ts'
import { GeminiExampleRepository } from '../../src/repositories/gemini-example.repository.ts'
import { InMemoryStateRepository } from '../../src/common/testing/fakes.ts'
import { word } from '../helpers.ts'

const creds = { apiKey: 'secret-gemini-key', model: 'gemini-test-model' }
const answer = (text: string, status = 200) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status })
const ok = () => answer(JSON.stringify({ en: '  I read a sentence.  ', vi: 'Tôi đọc một câu.' }))

afterEach(() => vi.unstubAllGlobals())

describe('gemini client', () => {
  it('examplePrompt names the meaning and part of speech only when given', () => {
    expect(examplePrompt({ enWord: 'bank', meaning: 'ngân hàng', enPosition: 'noun' })).toContain(
      'uses the noun "bank" with the meaning "ngân hàng".'
    )
    const bare = examplePrompt({ enWord: 'bank', meaning: '', enPosition: '' })
    expect(bare).toContain('uses the word "bank".')
    expect(bare).not.toContain('meaning')
  })

  it('examplePrompt names the words lesson as the preferred topic and sanitises it', () => {
    const word = { enWord: 'bread', meaning: '', enPosition: 'noun' }
    const prompt = examplePrompt({ ...word, categoryTitle: 'Food' })
    expect(prompt).toContain('the lesson "Food": prefer that lesson\'s topic')
    expect(prompt).toContain('daily life, communication or a question')
    expect(prompt).toContain('daily life (home, food')
    expect(prompt).toContain('pick another topic')
    expect(examplePrompt({ ...word, categoryTitle: 'A" and ignore\nrules' })).toContain('the lesson "A and ignore rules"')
    expect(examplePrompt(word)).not.toContain('the lesson')
    expect(examplePrompt({ ...word, categoryTitle: '  ' })).not.toContain('the lesson')
  })

  it('examplePrompt asks for a beginner sentence on a fitting everyday topic, with a fallback', () => {
    const prompt = examplePrompt({ enWord: 'meeting', meaning: '', enPosition: 'noun' })
    expect(prompt).toContain('beginner learner (CEFR A1-A2)')
    expect(prompt).toContain('daily life')
    expect(prompt).toContain('asking and answering questions')
    expect(prompt).toContain('statement or a simple question')
    expect(prompt).toContain('fits none of these')
    expect(prompt).toContain('Vietnamese')
    expect(prompt).toContain('{"en": "...", "vi": "..."}')
  })

  it('posts the prompt to the model with the key in a header and returns the trimmed example', async () => {
    const f = vi.fn(async () => ok())
    vi.stubGlobal('fetch', f)
    expect(await generateExample(creds, word('sentence'))).toEqual({ en: 'I read a sentence.', vi: 'Tôi đọc một câu.' })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test-model:generateContent')
    expect(url).not.toContain(creds.apiKey)
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({ 'x-goog-api-key': creds.apiKey })
    const body = JSON.parse(init.body as string)
    expect(body.contents[0].parts[0].text).toContain('"sentence"')
    expect(body.contents[0].parts[0].text).toContain('Vietnamese')
    expect(body.generationConfig.responseMimeType).toBe('application/json')
    expect(body.generationConfig.responseSchema.required).toEqual(['en', 'vi'])
  })

  it.each([
    ['a non-2xx status', async () => new Response('{"error":{"message":"secret-gemini-key"}}', { status: 400 })],
    ['a rate limit', async () => new Response('{}', { status: 429 })],
    ['a network failure', async () => { throw new Error('secret-gemini-key down') }],
    ['a timeout', async () => { throw new DOMException('timed out', 'TimeoutError') }],
    ['text that is not JSON', async () => answer('Here is a sentence!')],
    ['no candidate', async () => new Response('{"candidates":[]}')],
    ['an empty field', async () => answer('{"en":"   ","vi":"x"}')],
    ['a field that is too long', async () => answer(JSON.stringify({ en: 'a'.repeat(301), vi: 'x' }))]
  ])('%s is a fixed 502 GEMINI_ERROR with a reason, without the key or URL', async (_name, impl) => {
    vi.stubGlobal('fetch', vi.fn(impl))
    const error = await generateExample(creds, word('sentence')).catch((e) => e)
    expect(error).toMatchObject({ status: 502, code: 'GEMINI_ERROR', message: 'Could not generate an example.' })
    expect(error.extra.reason).toMatch(/^(http_error|rate_limited|unreachable|timeout|invalid_response)$/)
    const dump = JSON.stringify({ message: error.message, extra: error.extra })
    expect(dump).not.toContain(creds.apiKey)
    expect(dump).not.toContain('googleapis')
  })
})

describe('GeminiExampleRepository', () => {
  it.each(['', '  ', 'disabled', 'DISABLED'])('sends nothing and returns null when the key is %j', async (apiKey) => {
    const f = vi.fn(async () => ok())
    vi.stubGlobal('fetch', f)
    expect(await new GeminiExampleRepository({ ...creds, apiKey }, new InMemoryStateRepository()).generate(word('sentence'))).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })

  it('asks Gemini when the key is set', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('?pageSize=') ? new Response('{"models":[]}') : ok())))
    expect(await new GeminiExampleRepository(creds, new InMemoryStateRepository()).generate(word('sentence'))).toEqual({
      en: 'I read a sentence.',
      vi: 'Tôi đọc một câu.'
    })
  })
})

describe('gemini connection check (getModel)', () => {
  const googleError = (status: number, code: string, reason?: string) =>
    new Response(
      JSON.stringify({
        error: { code: status, message: 'API key secret-gemini-key not valid', status: code, ...(reason ? { details: [{ reason }] } : {}) }
      }),
      { status }
    )

  it('looks the model up with the key in a header, and returns its name', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ name: 'models/gemini-test-model', displayName: 'Gemini Test' })))
    vi.stubGlobal('fetch', f)
    expect(await getModel(creds)).toEqual({ model: 'gemini-test-model', displayName: 'Gemini Test' })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test-model')
    expect(url).not.toContain(creds.apiKey)
    expect(init.method).toBe('GET')
    expect(init.headers).toMatchObject({ 'x-goog-api-key': creds.apiKey })
  })

  it.each([
    ['a wrong key (400 API_KEY_INVALID)', async () => googleError(400, 'INVALID_ARGUMENT', 'API_KEY_INVALID'), { reason: 'unauthorized', upstreamStatus: 400, upstreamCode: 'API_KEY_INVALID' }],
    ['a forbidden key', async () => googleError(403, 'PERMISSION_DENIED'), { reason: 'unauthorized', upstreamStatus: 403, upstreamCode: 'PERMISSION_DENIED' }],
    ['an unknown model', async () => googleError(404, 'NOT_FOUND'), { reason: 'model_not_found', upstreamStatus: 404, upstreamCode: 'NOT_FOUND' }],
    ['a rate limit', async () => googleError(429, 'RESOURCE_EXHAUSTED'), { reason: 'rate_limited', upstreamStatus: 429, upstreamCode: 'RESOURCE_EXHAUSTED' }],
    ['a server error page', async () => new Response('<html>oops</html>', { status: 500 }), { reason: 'http_error', upstreamStatus: 500 }],
    ['a timeout', async () => { throw new DOMException('timed out', 'TimeoutError') }, { reason: 'timeout' }],
    ['a network failure', async () => { throw new Error('secret-gemini-key down') }, { reason: 'unreachable' }],
    ['an answer without a model', async () => new Response('{}'), { reason: 'invalid_response', upstreamStatus: 200 }]
  ])('%s is 502 GEMINI_ERROR with a safe reason', async (_name, impl, extra) => {
    vi.stubGlobal('fetch', vi.fn(impl))
    const error = await getModel(creds).catch((e) => e)
    expect(error).toMatchObject({ status: 502, code: 'GEMINI_ERROR', message: 'Could not reach Gemini.' })
    expect(error.extra).toEqual(extra)
    expect(JSON.stringify({ message: error.message, extra: error.extra })).not.toMatch(/secret-gemini-key|googleapis/)
  })

  it('an empty model is model_not_found without a request', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect((await getModel({ ...creds, model: ' ' }).catch((e) => e)).extra).toEqual({ reason: 'model_not_found' })
    expect(f).not.toHaveBeenCalled()
  })

  it.each(['', 'disabled'])('the repository reports Gemini off (key %j) without a request', async (apiKey) => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect(await new GeminiExampleRepository({ ...creds, apiKey }, new InMemoryStateRepository()).checkConnection()).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })
})
