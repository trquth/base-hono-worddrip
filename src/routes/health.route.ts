import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { AppEnv } from '../app.ts'
import { ok } from '../common/http/envelope.ts'
import { okResponse, supabaseUnavailableResponse, unauthorizedResponse } from '../common/http/openapi.ts'
import { validationHook } from '../common/http/validation.ts'
import { VERSION } from '../common/version.ts'
import { vocabularyCheckSchema } from '../schemas/health.schema.ts'
import { checkVocabulary } from '../services/health.service.ts'

const healthSchema = z.object({ status: z.literal('ok'), version: z.string().openapi({ example: '0.1.0' }) })

const route = (path: '/' | '/health', summary: string) =>
  createRoute({
    method: 'get',
    path,
    tags: ['Health'],
    summary,
    responses: { 200: okResponse(healthSchema, 'The service is up.') }
  })

const supabaseRoute = createRoute({
  method: 'get',
  path: '/health/supabase',
  tags: ['Health'],
  summary: 'Check the Supabase connection',
  description:
    "Reads the vocabulary the way the bot does: the first lesson, its first word and that word's picture, and answers " +
    '`status: "connected"`. When a read fails it answers 503 `SUPABASE_ERROR` with `status: "error"`, the failing ' +
    '`step` (`lessons` or `words`), the `reason` (`not_configured`, `unauthorized`, `not_found`, `timeout`, ' +
    '`unreachable`, `invalid_response`, `http_error`), a `hint`, and `upstreamStatus` / `upstreamCode` when Supabase ' +
    'answered. A missing picture is only reported (`pictureFound: false`). The URL and key never appear.',
  security: [{ Bearer: [] }],
  responses: {
    200: okResponse(vocabularyCheckSchema, 'Connected: Supabase answered.'),
    401: unauthorizedResponse,
    503: supabaseUnavailableResponse
  }
})

export const healthRoute = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  // `/` answers exactly like `/health`.
  .openapi(route('/', 'Liveness (same as /health)'), (c) => ok(c, { status: 'ok' as const, version: VERSION }, 200))
  .openapi(route('/health', 'Liveness'), (c) => ok(c, { status: 'ok' as const, version: VERSION }, 200))
  .openapi(supabaseRoute, async (c) => ok(c, await checkVocabulary(c.var.bot.vocab), 200))
