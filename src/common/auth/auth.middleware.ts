import { createMiddleware } from 'hono/factory'
import type { AppEnv } from '../../app.ts'
import { ErrorCode, err } from '../http/error-code.ts'
import { safeEqual } from './safe-equal.ts'

const BEARER = /^Bearer (.*)$/

/** Requires `Authorization: Bearer <ADMIN_API_KEY>`. Every failure is the same 401; no configured key fails closed. */
export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const expected = c.env.ADMIN_API_KEY
  const supplied = BEARER.exec(c.req.header('authorization') ?? '')?.[1]
  // Always compare, even when the header is missing, so timing does not reveal why it failed.
  const equal = await safeEqual(supplied ?? '', expected ?? '')
  if (!expected || supplied === undefined || !equal) {
    throw err(401, ErrorCode.UNAUTHORIZED, 'Invalid or missing API key.')
  }
  await next()
})
