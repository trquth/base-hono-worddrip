import { describe, expect, it } from 'vitest'
import { AppError, ErrorCode, err } from '../../../src/common/http/error-code.ts'

describe('err', () => {
  it('carries status, code, message and extra', () => {
    const e = err(502, ErrorCode.TELEGRAM_ERROR, 'Nope.', { retryAfterSeconds: 3 })
    expect(e).toBeInstanceOf(AppError)
    expect(e.status).toBe(502)
    expect(e.code).toBe('TELEGRAM_ERROR')
    expect(e.message).toBe('Nope.')
    expect(e.extra).toEqual({ retryAfterSeconds: 3 })
  })

  it('defaults extra to an empty object', () => {
    expect(err(502, ErrorCode.TELEGRAM_ERROR, 'x').extra).toEqual({})
  })

  it('has a GEMINI_ERROR code for the word example generator', () => {
    expect(ErrorCode.GEMINI_ERROR).toBe('GEMINI_ERROR')
  })
})
