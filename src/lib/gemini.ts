import { z } from '@hono/zod-openapi'
import { ErrorCode, err } from '../common/http/error-code.ts'
import { HttpClientError, httpRequest, type HttpResponse } from '../common/http/http-client.ts'
import type { ExampleInput, ExampleWriterInfo, WordExample } from '../models/vocabulary.ts'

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

/** Why the connection check failed. Safe to show: none of these carries the URL or the key. */
export type GeminiFailureReason =
  | 'unauthorized'
  | 'model_not_found'
  | 'rate_limited'
  | 'timeout'
  | 'unreachable'
  | 'invalid_response'
  | 'http_error'

const CHECK_TIMEOUT_MS = 8_000
const CHECK_ERROR_MESSAGE = 'Could not reach Gemini.'

/** Only a code like `API_KEY_INVALID` or `NOT_FOUND` is passed on: never Google's free text, which could echo a value. */
const UPSTREAM_CODE = /^[A-Z][A-Z0-9_]{1,63}$/

type GoogleError = { error?: { status?: unknown; details?: { reason?: unknown }[] } }
type ModelResponse = { name?: unknown; displayName?: unknown }

/** Google's most precise code: a detail's `reason` (`API_KEY_INVALID`) before the general `status` (`INVALID_ARGUMENT`). */
function upstreamCodeOf(body: unknown): string | undefined {
  const error = (body as GoogleError | undefined)?.error
  const codes = [...(error?.details ?? []).map((d) => d?.reason), error?.status]
  return codes.find((c): c is string => typeof c === 'string' && UPSTREAM_CODE.test(c))
}

function reasonFor(status: number, upstreamCode: string | undefined): GeminiFailureReason {
  // Google answers a wrong key with 400 API_KEY_INVALID, not 401.
  if (status === 401 || status === 403 || upstreamCode === 'API_KEY_INVALID') return 'unauthorized'
  if (status === 404) return 'model_not_found'
  if (status === 429) return 'rate_limited'
  return 'http_error'
}

function checkError(reason: GeminiFailureReason, upstreamStatus?: number, upstreamCode?: string) {
  return err(502, ErrorCode.GEMINI_ERROR, CHECK_ERROR_MESSAGE, {
    reason,
    ...(upstreamStatus !== undefined ? { upstreamStatus } : {}),
    ...(upstreamCode !== undefined ? { upstreamCode } : {})
  })
}

/**
 * Looks the configured model up (`GET models/<model>`): proves the key works and the model exists without spending
 * generation quota. Any failure is 502 `GEMINI_ERROR` with `extra.reason` (plus Google's `upstreamStatus` and a
 * code-like `upstreamCode` when it answered); the key and URL never appear.
 */
export async function getModel(creds: GeminiCredentials): Promise<ExampleWriterInfo> {
  const model = creds.model?.trim() ?? ''
  if (!model) throw checkError('model_not_found')
  let res: HttpResponse<unknown>
  try {
    res = await httpRequest<unknown>(`${BASE_URL}/${encodeURIComponent(model)}`, {
      headers: { 'x-goog-api-key': creds.apiKey },
      timeoutMs: CHECK_TIMEOUT_MS,
      // An error page may not be JSON: keep the status so the reason is still known.
      lenient: true
    })
  } catch (error) {
    throw checkError(error instanceof HttpClientError && error.kind === 'timeout' ? 'timeout' : 'unreachable')
  }
  if (!res.ok) {
    const code = upstreamCodeOf(res.data)
    throw checkError(reasonFor(res.status, code), res.status, code)
  }
  const data = res.data as ModelResponse | undefined
  if (typeof data?.name !== 'string') throw checkError('invalid_response', res.status)
  return { model, displayName: typeof data.displayName === 'string' ? data.displayName.slice(0, 100) : null }
}
