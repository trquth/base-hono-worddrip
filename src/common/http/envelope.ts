import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { ErrorCode } from './error-code.ts'

export interface SuccessEnvelope<T> {
  success: true
  data: T
  message: string
  timestamp: string
}

/**
 * The success envelope. `message` is the body's own string `message` when it has one
 * (e.g. "Saved."), otherwise "OK". The body is kept whole under `data`.
 */
export function envelope<T>(data: T): SuccessEnvelope<T> {
  const own =
    data && typeof data === 'object' && !Array.isArray(data) ? (data as { message?: unknown }).message : undefined
  return {
    success: true,
    data,
    message: typeof own === 'string' ? own : 'OK',
    timestamp: new Date().toISOString()
  }
}

/** The one way a route answers successfully. */
export function ok<T, S extends ContentfulStatusCode = 200>(c: Context, data: T, status: S = 200 as S) {
  return c.json(envelope(data), status)
}

/** Every failure as `{ success: false, error: { code, message, details?, ...extra }, timestamp }`. */
export function failureBody(code: ErrorCode, message: string, extra: Record<string, unknown> = {}) {
  return {
    success: false as const,
    error: { ...extra, code, message },
    timestamp: new Date().toISOString()
  }
}
