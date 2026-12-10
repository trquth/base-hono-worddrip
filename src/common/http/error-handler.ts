import type { ErrorHandler, NotFoundHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { failureBody } from './envelope.ts'
import { AppError, ErrorCode } from './error-code.ts'

const SOMETHING_WRONG = 'Something went wrong.'

/** Code for HTTP errors raised without one of ours (unknown route, a plain HTTPException...). */
function codeForStatus(status: number): ErrorCode {
  if (status === 401) return ErrorCode.UNAUTHORIZED
  if (status === 403) return ErrorCode.FORBIDDEN
  if (status === 404) return ErrorCode.NOT_FOUND
  if (status >= 500) return ErrorCode.INTERNAL_ERROR
  return ErrorCode.UNPROCESSABLE
}

/** Unknown route: 404 NOT_FOUND. */
export const notFoundHandler: NotFoundHandler = (c) => c.json(failureBody(ErrorCode.NOT_FOUND, 'Not found.'), 404)

/** Every failure as a failure envelope. Only errors that are not HTTP errors are logged, and their message never reaches the client. */
export const errorHandler: ErrorHandler = (error, c) => {
  if (error instanceof AppError) {
    const retryAfter = error.extra.retryAfterSeconds
    if (typeof retryAfter === 'number') c.header('Retry-After', String(retryAfter))
    return c.json(failureBody(error.code, error.message, error.extra), error.status)
  }
  if (error instanceof HTTPException) {
    if (error.status === 400) {
      // The validator throws a plain 400 when the body is not parseable JSON.
      const details = [{ field: '(body)', issue: 'Malformed JSON.' }]
      return c.json(failureBody(ErrorCode.VALIDATION_ERROR, 'Malformed JSON.', { details }), 422)
    }
    const code = codeForStatus(error.status)
    const message =
      error.status === 404 ? 'Not found.' : error.status >= 500 ? SOMETHING_WRONG : error.message || 'Request failed.'
    return c.json(failureBody(code, message), error.status)
  }
  console.error(error)
  return c.json(failureBody(ErrorCode.INTERNAL_ERROR, SOMETHING_WRONG), 500)
}
