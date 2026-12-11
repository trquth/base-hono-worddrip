import { z } from '@hono/zod-openapi'
import { ErrorCode, err } from '../common/http/error-code.ts'
import { httpRequest } from '../common/http/http-client.ts'
import type { ExampleInput, WordExample } from '../models/vocabulary.ts'

export type GeminiCredentials = { apiKey: string; model: string }

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
const REQUEST_TIMEOUT_MS = 8_000
const ERROR_MESSAGE = 'Could not generate an example.'

type GenerateContentResponse = { candidates?: { content?: { parts?: { text?: string }[] } }[] }

const exampleSchema = z.object({
  en: z.string().trim().min(1).max(300),
  vi: z.string().trim().min(1).max(300)
})

/** Where the example sentences take place: change these lines to steer every example (card and API). */
export const EXAMPLE_TOPICS =
  'Set the sentence in everyday communication (talking, asking, messaging, phone calls) or at work (office, ' +
  'colleagues, meetings, emails). Use common words and the present simple or present continuous tense where possible. ' +
  'If the word does not fit those topics naturally, use a simple everyday situation instead.'

export function examplePrompt(word: ExampleInput): string {
  const meaning = word.meaning.trim() ? ` with the meaning "${word.meaning.trim()}"` : ''
  return (
    `Write one short, simple English sentence (15 words or fewer) for a beginner learner (CEFR A1-A2) that uses the ` +
    `${word.enPosition.trim() || 'word'} "${word.enWord.trim()}"${meaning}. ` +
    `${EXAMPLE_TOPICS} ` +
    'Then translate that sentence into natural Vietnamese. Answer as JSON: {"en": "...", "vi": "..."}.'
  )
}

/**
 * Asks Gemini for one example sentence and its Vietnamese translation. The key goes only in a header and the URL
 * never leaves this function: every failure is the same fixed 502 `GEMINI_ERROR`.
 */
export async function generateExample(creds: GeminiCredentials, word: ExampleInput): Promise<WordExample> {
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
