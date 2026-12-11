import { AppError, ErrorCode, err } from '../common/http/error-code.ts'
import type { GeminiFailureReason } from '../lib/gemini.ts'
import type { SupabaseFailureReason } from '../lib/supabase.ts'
import type { ExampleRepository } from '../repositories/example.repository.ts'
import type { VocabularyRepository } from '../repositories/vocabulary.repository.ts'

export type VocabularyCheck = {
  status: 'connected'
  /** Supabase answered but has no lessons, or the first lesson has no words. */
  empty: boolean
  lessonPages: number
  /** The first lesson and its first word; null when there is no lesson. `word` is null when the lesson has no words. */
  sample: { lessonId: string; lessonTitle: string; word: string | null; pictureFound: boolean } | null
  durationMs: number
}

/** What to look at for each failure. Fixed text: it never echoes a configured value. */
export const SUPABASE_HINTS: Record<SupabaseFailureReason, string> = {
  not_configured: 'Set SUPABASE_URL and SUPABASE_API_KEY.',
  unauthorized: "Check SUPABASE_API_KEY (the project's anon key).",
  not_found: 'Check SUPABASE_URL (the project URL) and that the database function exists.',
  timeout: 'Supabase did not answer in time; try again.',
  unreachable: 'Supabase could not be reached; check SUPABASE_URL.',
  invalid_response: 'Supabase answered something that is not JSON; check SUPABASE_URL.',
  http_error: 'Supabase answered with an error; see upstreamStatus.'
}

type Step = 'lessons' | 'words'

/**
 * Reads the vocabulary store the way the bot does: the first lesson page, that lesson's first word, and the word's
 * picture. When Supabase answers it returns `status: "connected"`. When a read fails it throws 503 `SUPABASE_ERROR`
 * "Could not connect to Supabase." with `status: "error"`, the failing `step`, the `reason`, a `hint` and Supabase's
 * own status and code. A missing picture is only reported. The picture URL is not returned: it contains the project
 * URL, a secret binding.
 */
export async function checkVocabulary(vocab: VocabularyRepository): Promise<VocabularyCheck> {
  const started = Date.now()
  const elapsed = () => Date.now() - started

  async function step<T>(name: Step, read: () => Promise<T>): Promise<T> {
    try {
      return await read()
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== ErrorCode.SUPABASE_ERROR) throw error
      const reason = (error.extra.reason as SupabaseFailureReason | undefined) ?? 'http_error'
      const { upstreamStatus, upstreamCode } = error.extra
      throw err(503, ErrorCode.SUPABASE_ERROR, 'Could not connect to Supabase.', {
        status: 'error',
        step: name,
        reason,
        hint: SUPABASE_HINTS[reason] ?? SUPABASE_HINTS.http_error,
        ...(upstreamStatus !== undefined ? { upstreamStatus } : {}),
        ...(upstreamCode !== undefined ? { upstreamCode } : {}),
        durationMs: elapsed()
      })
    }
  }

  const done = (check: Omit<VocabularyCheck, 'status' | 'durationMs'>): VocabularyCheck => ({
    status: 'connected',
    ...check,
    durationMs: elapsed()
  })

  const lesson = (await step('lessons', () => vocab.getLessonsPaging(1, 1)))[0]
  if (!lesson) return done({ empty: true, lessonPages: 0, sample: null })
  const lessonPages = lesson.totalPages || 1
  const sample = { lessonId: lesson.id, lessonTitle: lesson.title }

  const word = (await step('words', () => vocab.getWordsPaging(lesson.id, 1, 1)))[0]
  if (!word) return done({ empty: true, lessonPages, sample: { ...sample, word: null, pictureFound: false } })

  const pictureFound = (await vocab.getWordImageUrl(word)) !== null
  return done({ empty: false, lessonPages, sample: { ...sample, word: word.enWord, pictureFound } })
}

export type GeminiCheck = {
  status: 'connected'
  model: string
  displayName: string | null
  candidates: string[]
  discoveredAt: string | null
  durationMs: number
}

/** What to look at for each Gemini failure. Fixed text: it never echoes a configured value. */
export const GEMINI_HINTS: Record<GeminiFailureReason, string> = {
  unauthorized: 'Check GEMINI_API_KEY (a key from Google AI Studio).',
  model_not_found: 'Check GEMINI_MODEL: Gemini has no model by that name for this key.',
  rate_limited: 'Gemini is rate limiting this key; wait and try again, or check its quota in Google AI Studio.',
  timeout: 'Gemini did not answer in time; try again.',
  unreachable: 'Gemini could not be reached; try again later.',
  invalid_response: 'Gemini answered something unexpected; try again later.',
  http_error: 'Gemini answered with an error; see upstreamStatus and upstreamCode.'
}

/**
 * Checks that Gemini can be reached with the key and that the model the next example tries first exists, without
 * generating anything. Connected:
 * `status: "connected"` with the model. Turned off (key empty or `disabled`): 503 `NOT_CONFIGURED`. Failed: 503
 * `GEMINI_ERROR` "Could not connect to Gemini." with `status: "error"`, the `reason`, a `hint` and Google's status and code.
 */
export async function checkGemini(examples: ExampleRepository): Promise<GeminiCheck> {
  const started = Date.now()
  const elapsed = () => Date.now() - started
  let info: Awaited<ReturnType<ExampleRepository['checkConnection']>>
  try {
    info = await examples.checkConnection()
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== ErrorCode.GEMINI_ERROR) throw error
    const reason = (error.extra.reason as GeminiFailureReason | undefined) ?? 'http_error'
    const { upstreamStatus, upstreamCode } = error.extra
    throw err(503, ErrorCode.GEMINI_ERROR, 'Could not connect to Gemini.', {
      status: 'error',
      reason,
      hint: GEMINI_HINTS[reason] ?? GEMINI_HINTS.http_error,
      ...(upstreamStatus !== undefined ? { upstreamStatus } : {}),
      ...(upstreamCode !== undefined ? { upstreamCode } : {}),
      durationMs: elapsed()
    })
  }
  if (!info) {
    throw err(503, ErrorCode.NOT_CONFIGURED, 'Gemini is not configured.', {
      status: 'error',
      hint: 'Set GEMINI_API_KEY to a key from Google AI Studio; "disabled" turns Gemini off.'
    })
  }
  const { model, displayName, candidates, discoveredAt } = info
  return { status: 'connected', model, displayName, candidates, discoveredAt, durationMs: elapsed() }
}
