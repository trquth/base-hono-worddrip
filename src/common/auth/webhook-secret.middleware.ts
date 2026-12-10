import { createMiddleware } from 'hono/factory'
import type { AppEnv } from '../../app.ts'
import { ErrorCode, err } from '../http/error-code.ts'
import { safeEqual } from './safe-equal.ts'

/**
 * Requires Telegram's `X-Telegram-Bot-Api-Secret-Token` header to equal `TELEGRAM_WEBHOOK_SECRET`, so only Telegram
 * (which got the secret from `setWebhook`) can drive the bot. Every failure is the same 401; an unset secret fails closed.
 */
export const webhookSecretMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const expected = c.env.TELEGRAM_WEBHOOK_SECRET
  const supplied = c.req.header('x-telegram-bot-api-secret-token')
  const equal = await safeEqual(supplied ?? '', expected ?? '')
  if (!expected || supplied === undefined || !equal) {
    throw err(401, ErrorCode.UNAUTHORIZED, 'Invalid or missing webhook secret.')
  }
  await next()
})
