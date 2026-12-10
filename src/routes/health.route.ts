import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { AppEnv } from '../app.ts'
import { ok } from '../common/http/envelope.ts'
import { okResponse } from '../common/http/openapi.ts'
import { validationHook } from '../common/http/validation.ts'
import { VERSION } from '../common/version.ts'

const healthSchema = z.object({ status: z.literal('ok'), version: z.string().openapi({ example: '0.1.0' }) })

const route = (path: '/' | '/health', summary: string) =>
  createRoute({
    method: 'get',
    path,
    tags: ['Health'],
    summary,
    responses: { 200: okResponse(healthSchema, 'The service is up.') }
  })

export const healthRoute = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  // `/` answers exactly like `/health`.
  .openapi(route('/', 'Liveness (same as /health)'), (c) => ok(c, { status: 'ok' as const, version: VERSION }, 200))
  .openapi(route('/health', 'Liveness'), (c) => ok(c, { status: 'ok' as const, version: VERSION }, 200))
