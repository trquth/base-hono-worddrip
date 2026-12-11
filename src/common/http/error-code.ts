import { HTTPException } from 'hono/http-exception'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

export const ErrorCode = {
  TELEGRAM_ERROR: 'TELEGRAM_ERROR',
  /** The vocabulary store (Supabase) failed or answered something unexpected. */
  SUPABASE_ERROR: 'SUPABASE_ERROR',
  /** Gemini could not write a word example (off-path: the card is sent without it). */
  GEMINI_ERROR: 'GEMINI_ERROR',
  /** A required server binding is not set. */
  NOT_CONFIGURED: 'NOT_CONFIGURED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  UNPROCESSABLE: 'UNPROCESSABLE',
  INTERNAL_ERROR: 'INTERNAL_ERROR'
} as const

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode]

export type AppErrorInfo = {
  code: ErrorCode
  extra: Record<string, unknown>
}

/** An HTTPException that also carries a stable `ErrorCode` and extra fields for the error body. */
export class AppError extends HTTPException implements AppErrorInfo {
  readonly code: ErrorCode
  readonly extra: Record<string, unknown>

  constructor(status: ContentfulStatusCode, code: ErrorCode, message: string, extra: Record<string, unknown> = {}) {
    super(status, { message })
    this.code = code
    this.extra = extra
  }
}

export function err(
  status: ContentfulStatusCode,
  code: ErrorCode,
  message: string,
  extra?: Record<string, unknown>
): AppError {
  return new AppError(status, code, message, extra)
}
