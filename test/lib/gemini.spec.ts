import { afterEach, describe, expect, it, vi } from 'vitest'
import { examplePrompt, generateExample } from '../../src/lib/gemini.ts'
import { GeminiExampleRepository } from '../../src/repositories/gemini-example.repository.ts'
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

  it('examplePrompt asks for a beginner sentence about communication or work, with a fallback', () => {
    const prompt = examplePrompt({ enWord: 'meeting', meaning: '', enPosition: 'noun' })
    expect(prompt).toContain('beginner learner (CEFR A1-A2)')
    expect(prompt).toContain('everyday communication')
    expect(prompt).toContain('at work')
    expect(prompt).toContain('does not fit those topics naturally')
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
  ])('%s is a fixed 502 GEMINI_ERROR without the key or URL', async (_name, impl) => {
    vi.stubGlobal('fetch', vi.fn(impl))
    const error = await generateExample(creds, word('sentence')).catch((e) => e)
    expect(error).toMatchObject({ status: 502, code: 'GEMINI_ERROR', message: 'Could not generate an example.' })
    const dump = JSON.stringify({ message: error.message, extra: error.extra })
    expect(dump).not.toContain(creds.apiKey)
    expect(dump).not.toContain('googleapis')
  })
})

describe('GeminiExampleRepository', () => {
  it.each(['', '  ', 'disabled', 'DISABLED'])('sends nothing and returns null when the key is %j', async (apiKey) => {
    const f = vi.fn(async () => ok())
    vi.stubGlobal('fetch', f)
    expect(await new GeminiExampleRepository({ ...creds, apiKey }).generate(word('sentence'))).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })

  it('asks Gemini when the key is set', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ok()))
    expect(await new GeminiExampleRepository(creds).generate(word('sentence'))).toEqual({ en: 'I read a sentence.', vi: 'Tôi đọc một câu.' })
  })
})
