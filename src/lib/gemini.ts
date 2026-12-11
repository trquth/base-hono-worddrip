import { z } from '@hono/zod-openapi'
import { ErrorCode, err } from '../common/http/error-code.ts'
import { httpRequest } from '../common/http/http-client.ts'
import type { WordExample, WordModel } from '../models/vocabulary.ts'

export type GeminiCredentials = { apiKey: string; model: string }

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
const REQUEST_TIMEOUT_MS = 8_000
const ERROR_MESSAGE = 'Could not generate an example.'

type GenerateContentResponse = { candidates?: { content?: { parts?: { text?: string }[] } }[] }

const exampleSchema = z.object({
  en: z.string().trim().min(1).max(300),
  vi: z.string().trim().min(1).max(300)
})

export function examplePrompt(word: WordModel): string {
  return (
    `Write one short, simple English sentence (15 words or fewer) for a beginner learner that uses the ` +
    `${word.enPosition || 'word'} "${word.enWord}" with the meaning "${word.meaning}". ` +
    'Then translate that sentence into natural Vietnamese. Answer as JSON: {"en": "...", "vi": "..."}.'
  )
}

/**
 * Asks Gemini for one example sentence and its Vietnamese translation. The key goes only in a header and the URL
 * never leaves this function: every failure is the same fixed 502 `GEMINI_ERROR`.
 */
export async function generateExample(creds: GeminiCredentials, word: WordModel): Promise<WordExample> {
  try {
    const res = await httpRequest<GenerateContentResponse>(`${BASE_URL}/${encodeURIComponent(creds.model)}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': creds.apiKey },
      json: {
        contents: [{ role: 'user', parts: [{ text: examplePrompt(word) }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: { en: { type: 'STRING' }, vi: { type: 'STRING' } },
            required: ['en', 'vi']
          }
        }
      },
      timeoutMs: REQUEST_TIMEOUT_MS
    })
    if (!res.ok) throw new Error('status')
    const text = res.data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
    return exampleSchema.parse(JSON.parse(text))
  } catch {
    throw err(502, ErrorCode.GEMINI_ERROR, ERROR_MESSAGE)
  }
}
