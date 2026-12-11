import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { AppEnv } from '../app.ts'
import { APP_ICON_SVG } from '../common/http/icon.ts'
import { validationHook } from '../common/http/validation.ts'

/** Browsers ask for `/favicon.ico` on their own; both paths answer the same SVG. Hidden from the API docs. */
const route = (path: '/favicon.svg' | '/favicon.ico') =>
  createRoute({
    method: 'get',
    path,
    hide: true,
    responses: { 200: { description: 'The app icon (SVG).', content: { 'image/svg+xml': { schema: z.string() } } } }
  })

const serve = (c: { body: (data: string, status: 200, headers: Record<string, string>) => Response }) =>
  c.body(APP_ICON_SVG, 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' })

export const iconRoute = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  .openapi(route('/favicon.svg'), (c) => serve(c))
  .openapi(route('/favicon.ico'), (c) => serve(c))
