import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { AppEnv } from '../app.ts'
import { ok } from '../common/http/envelope.ts'
import { okResponse, unauthorizedResponse, validationResponse } from '../common/http/openapi.ts'
import { validationHook } from '../common/http/validation.ts'
import { telegramUpdateSchema } from '../schemas/telegram-update.schema.ts'
import { handleUpdate } from '../services/telegram-bot.service.ts'

const handledSchema = z.object({ handled: z.boolean() })

const route = createRoute({
  method: 'post',
  path: '/',
  tags: ['Telegram webhook'],
  summary: 'Receive a Telegram update',
  description:
    'Called by Telegram (registered with `POST /telegram/webhook/set`). Needs the `X-Telegram-Bot-Api-Secret-Token` header. ' +
    'Handles `/all_lessons` and the inline buttons of the configured chat; an update from another chat is acknowledged and ignored. ' +
    'A failure while answering is logged and still acknowledged with 200, because Telegram would otherwise retry the update.',
  security: [{ WebhookSecret: [] }],
  request: { body: { required: true, content: { 'application/json': { schema: telegramUpdateSchema } } } },
  responses: {
    200: okResponse(handledSchema, 'The update was received; `handled` says whether the bot acted on it.'),
    401: unauthorizedResponse,
    422: validationResponse
  }
})

export const telegramWebhookRoute = new OpenAPIHono<AppEnv>({ defaultHook: validationHook }).openapi(route, async (c) => {
  const update = c.req.valid('json')
  let handled = false
  try {
    handled = await handleUpdate(c.var.bot, update, c.env.TELEGRAM_CHAT_ID)
  } catch (error) {
    // Never rethrow: a non-2xx makes Telegram redeliver the same update again and again.
    console.error(error)
  }
  return ok(c, { handled }, 200)
})
