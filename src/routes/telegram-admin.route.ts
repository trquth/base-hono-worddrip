import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { AppEnv } from '../app.ts'
import { ok } from '../common/http/envelope.ts'
import { okResponse, telegramErrorResponse, unauthorizedResponse, validationResponse } from '../common/http/openapi.ts'
import { validationHook } from '../common/http/validation.ts'
import { getWebhookInfo, setWebhook } from '../lib/telegram.ts'

const setBodySchema = z
  .object({
    url: z.url({ protocol: /^https$/ }).max(500).optional().openapi({
      description: "Public https URL Telegram should call. Defaults to this Worker's own `/telegram/webhook`.",
      example: 'https://base-hono-worddrip.example.workers.dev/telegram/webhook'
    })
  })
  .openapi('SetWebhookBody')

const infoSchema = z.object({
  url: z.string(),
  pendingUpdateCount: z.number(),
  lastErrorMessage: z.string().nullable()
})

const setRoute = createRoute({
  method: 'post',
  path: '/set',
  tags: ['Telegram webhook'],
  summary: 'Point the bot at this Worker',
  description: 'Registers the webhook with Telegram, with `TELEGRAM_WEBHOOK_SECRET` as the secret token. Run it once after each deploy to a new URL.',
  security: [{ Bearer: [] }],
  request: { body: { required: false, content: { 'application/json': { schema: setBodySchema } } } },
  responses: {
    200: okResponse(z.object({ url: z.string() }), 'The webhook is set.'),
    401: unauthorizedResponse,
    422: validationResponse,
    502: telegramErrorResponse
  }
})

const infoRoute = createRoute({
  method: 'get',
  path: '/info',
  tags: ['Telegram webhook'],
  summary: 'Check the webhook',
  description: "Telegram's view of the webhook: the URL, how many updates wait, and the last delivery error if any.",
  security: [{ Bearer: [] }],
  responses: {
    200: okResponse(infoSchema, 'The current webhook state.'),
    401: unauthorizedResponse,
    502: telegramErrorResponse
  }
})

export const telegramAdminRoute = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  .openapi(setRoute, async (c) => {
    const body = c.req.valid('json')
    const url = body?.url ?? `${new URL(c.req.url).origin}/telegram/webhook`
    await setWebhook(c.env.TELEGRAM_BOT_TOKEN, url, c.env.TELEGRAM_WEBHOOK_SECRET)
    return ok(c, { url }, 200)
  })
  .openapi(infoRoute, async (c) => {
    const info = await getWebhookInfo(c.env.TELEGRAM_BOT_TOKEN)
    return ok(
      c,
      { url: info.url, pendingUpdateCount: info.pending_update_count, lastErrorMessage: info.last_error_message ?? null },
      200
    )
  })
