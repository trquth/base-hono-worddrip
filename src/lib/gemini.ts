import { z } from '@hono/zod-openapi'
import { AppError, ErrorCode, err } from '../common/http/error-code.ts'
import { HttpClientError, httpRequest, type HttpResponse } from '../common/http/http-client.ts'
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
  'Pick whichever of these topics fits the word most naturally: daily life (home, food, shopping, weather), ' +
  'communication (talking, messaging, phone calls), asking and answering questions, family and friends, school and ' +
  'study, travel and directions, health, hobbies, or work. The sentence may be a statement or a simple question. Use ' +
  'common words and the present simple or present continuous tense where possible. If the word fits none of these, ' +
  'use a simple everyday situation instead.'

export function examplePrompt(word: ExampleInput): string {
  const meaning = word.meaning.trim() ? ` with the meaning "${word.meaning.trim()}"` : ''
  // The lesson comes from our own data, but it is still text in a prompt: no quotes or line breaks can escape it.
  const lesson = (word.categoryTitle ?? '').replace(/["\s]+/g, ' ').trim()
  const lessonTopic = lesson
    ? `The word comes from the lesson "${lesson}": prefer that lesson's topic, in a situation from daily life, ` +
      'communication or a question; if it does not fit the word naturally, pick another topic. '
    : ''
  return (
    `Write one short, simple English sentence (15 words or fewer) for a beginner learner (CEFR A1-A2) that uses the ` +
    `${word.enPosition.trim() || 'word'} "${word.enWord.trim()}"${meaning}. ` +
    lessonTopic +
    `${EXAMPLE_TOPICS} ` +
    'Then translate that sentence into natural Vietnamese. Answer as JSON: {"en": "...", "vi": "..."}.'
  )
}

/**
 * Asks one Gemini model for an example sentence and its Vietnamese translation. The key goes only in a header and the
 * URL never leaves this function: every failure is 502 `GEMINI_ERROR` "Could not generate an example." with a safe
 * `extra.reason` (plus Google's `upstreamStatus` and a code-like `upstreamCode` when it answered), so the caller can
 * tell a model problem (try another model) from a key problem.
 */
export async function generateExample(creds: GeminiCredentials, word: ExampleInput): Promise<WordExample> {
  let res: HttpResponse<GenerateContentResponse | undefined>
  try {
    res = await httpRequest<GenerateContentResponse | undefined>(
      `${BASE_URL}/${encodeURIComponent(creds.model)}:generateContent`,
      {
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
        timeoutMs: REQUEST_TIMEOUT_MS,
        // An error page may not be JSON: keep the status so the reason is still known.
        lenient: true
      }
    )
  } catch (error) {
    throw geminiError(ERROR_MESSAGE, error instanceof HttpClientError && error.kind === 'timeout' ? 'timeout' : 'unreachable')
  }
  if (!res.ok) {
    const code = upstreamCodeOf(res.data)
    throw geminiError(ERROR_MESSAGE, reasonFor(res.status, code), res.status, code)
  }
  try {
    const text = res.data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
    return exampleSchema.parse(JSON.parse(text))
  } catch {
    throw geminiError(ERROR_MESSAGE, 'invalid_response', res.status)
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

/** A model as Gemini describes it. */
export type GeminiModelInfo = { model: string; displayName: string | null }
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

function geminiError(message: string, reason: GeminiFailureReason, upstreamStatus?: number, upstreamCode?: string) {
  return err(502, ErrorCode.GEMINI_ERROR, message, {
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
export async function getModel(creds: GeminiCredentials): Promise<GeminiModelInfo> {
  const model = creds.model?.trim() ?? ''
  if (!model) throw geminiError(CHECK_ERROR_MESSAGE, 'model_not_found')
  let res: HttpResponse<unknown>
  try {
    res = await httpRequest<unknown>(`${BASE_URL}/${encodeURIComponent(model)}`, {
      headers: { 'x-goog-api-key': creds.apiKey },
      timeoutMs: CHECK_TIMEOUT_MS,
      // An error page may not be JSON: keep the status so the reason is still known.
      lenient: true
    })
  } catch (error) {
    throw geminiError(CHECK_ERROR_MESSAGE, error instanceof HttpClientError && error.kind === 'timeout' ? 'timeout' : 'unreachable')
  }
  if (!res.ok) {
    const code = upstreamCodeOf(res.data)
    throw geminiError(CHECK_ERROR_MESSAGE, reasonFor(res.status, code), res.status, code)
  }
  const data = res.data as ModelResponse | undefined
  if (typeof data?.name !== 'string') throw geminiError(CHECK_ERROR_MESSAGE, 'invalid_response', res.status)
  return { model, displayName: typeof data.displayName === 'string' ? data.displayName.slice(0, 100) : null }
}

type ListModelsResponse = { models?: { name?: unknown; supportedGenerationMethods?: unknown }[] }

/**
 * The models this key may use that can write text (`generateContent`), without the `models/` prefix. Costs no
 * generation quota. Failures are 502 `GEMINI_ERROR` "Could not reach Gemini." with a safe `reason`, like `getModel`.
 */
export async function listModels(creds: Pick<GeminiCredentials, 'apiKey'>): Promise<string[]> {
  let res: HttpResponse<ListModelsResponse | undefined>
  try {
    res = await httpRequest<ListModelsResponse | undefined>(`${BASE_URL}?pageSize=1000`, {
      headers: { 'x-goog-api-key': creds.apiKey },
      timeoutMs: CHECK_TIMEOUT_MS,
      lenient: true
    })
  } catch (error) {
    throw geminiError(CHECK_ERROR_MESSAGE, error instanceof HttpClientError && error.kind === 'timeout' ? 'timeout' : 'unreachable')
  }
  if (!res.ok) {
    const code = upstreamCodeOf(res.data)
    throw geminiError(CHECK_ERROR_MESSAGE, reasonFor(res.status, code), res.status, code)
  }
  if (!Array.isArray(res.data?.models)) throw geminiError(CHECK_ERROR_MESSAGE, 'invalid_response', res.status)
  return res.data.models.flatMap((m) =>
    typeof m?.name === 'string' &&
    Array.isArray(m.supportedGenerationMethods) &&
    m.supportedGenerationMethods.includes('generateContent')
      ? [m.name.replace(/^models\//, '')]
      : []
  )
}

/** The free-tier families, in the order they are tried: Flash-Lite (highest free limit), then Flash. */
const MODEL_FAMILIES = ['flash-lite', 'flash'] as const

/** A stable model of one family, e.g. `gemini-3.5-flash-lite`: no `-preview`, `-exp`, `-latest`, `-001`, `-tts`... */
const STABLE_MODEL = /^gemini-(\d+(?:\.\d+)?)-(flash-lite|flash)$/

const versionParts = (v: string) => v.split('.').map(Number)

function compareVersionsDesc(a: string, b: string): number {
  const [x, y] = [versionParts(a), versionParts(b)]
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (y[i] ?? 0) - (x[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

/**
 * The models to try, best first: the stable Flash-Lite models newest first, then the stable Flash models newest first,
 * then `fallback` (`GEMINI_MODEL`) when it is not already listed. Anything else in `names` is left out.
 */
export function rankModels(names: string[], fallback: string): string[] {
  const stable = [...new Set(names)].flatMap((name) => {
    const m = STABLE_MODEL.exec(name)
    return m ? [{ name, version: m[1]!, family: MODEL_FAMILIES.indexOf(m[2] as (typeof MODEL_FAMILIES)[number]) }] : []
  })
  stable.sort((a, b) => a.family - b.family || compareVersionsDesc(a.version, b.version))
  const ranked = stable.map((m) => m.name)
  const last = fallback.trim()
  return last && !ranked.includes(last) ? [...ranked, last] : ranked
}

/**
 * Whether another model may do better: the model is gone (404), its own quota is used up (429; free quotas are per
 * model), Google failed (5xx) or did not answer. A key problem (`unauthorized`) or a 4xx about the request is not.
 */
export function isModelProblem(error: unknown): boolean {
  if (!(error instanceof AppError) || error.code !== ErrorCode.GEMINI_ERROR) return false
  const { reason, upstreamStatus } = error.extra
  if (reason === 'model_not_found' || reason === 'rate_limited' || reason === 'timeout' || reason === 'unreachable') return true
  return reason === 'http_error' && typeof upstreamStatus === 'number' && upstreamStatus >= 500
}
