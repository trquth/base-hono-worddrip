import { SwaggerUI } from '@hono/swagger-ui'
import type { OpenAPIHono } from '@hono/zod-openapi'
import { createMiddleware } from 'hono/factory'
import { safeEqual } from '../auth/safe-equal.ts'
import { ErrorCode, err } from './error-code.ts'
import { VERSION } from '../version.ts'

const REALM = 'Worddrip API docs'

/** Where `SwaggerUI` loads Swagger's CSS and JS from; the page takes Swagger's own favicons from the same place. */
const SWAGGER_ASSETS = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist'

/**
 * The Swagger UI page. `@hono/swagger-ui`'s middleware writes no icon, so the browser would show the app's
 * `/favicon.ico`; the docs keep Swagger's default icon instead.
 */
const DOCS_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="description" content="Worddrip API documentation" />
<title>Worddrip API</title>
<link rel="icon" type="image/png" sizes="32x32" href="${SWAGGER_ASSETS}/favicon-32x32.png" />
<link rel="icon" type="image/png" sizes="16x16" href="${SWAGGER_ASSETS}/favicon-16x16.png" />
</head>
<body>
${SwaggerUI({ url: '/docs-json' })}
</body>
</html>`

type DocsBindings = { Bindings: { SWAGGER_ENABLED?: string; SWAGGER_USER?: string; SWAGGER_PASSWORD?: string } }

function decodeBasic(header: string | undefined): [string, string] {
  if (!header?.startsWith('Basic ')) return ['', '']
  try {
    const decoded = atob(header.slice(6))
    const i = decoded.indexOf(':')
    return i < 0 ? ['', ''] : [decoded.slice(0, i), decoded.slice(i + 1)]
  } catch {
    return ['', '']
  }
}

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

/** Exact match on the request URL's hostname: `localhost.example.com` is not local. */
function isLocalRequest(url: string): boolean {
  try {
    return LOCAL_HOSTNAMES.has(new URL(url).hostname)
  } catch {
    return false
  }
}

/**
 * Off unless `SWAGGER_ENABLED` is exactly "true" (then a plain 404, revealing nothing);
 * when on, no login on localhost (`pnpm start:dev`), otherwise Basic auth with `SWAGGER_USER` / `SWAGGER_PASSWORD`,
 * compared in constant time. Empty values fail closed.
 */
const docsGate = createMiddleware<DocsBindings>(async (c, next) => {
  if (c.env.SWAGGER_ENABLED !== 'true') throw err(404, ErrorCode.NOT_FOUND, 'Not found.')
  if (isLocalRequest(c.req.url)) return next()
  const user = c.env.SWAGGER_USER ?? ''
  const password = c.env.SWAGGER_PASSWORD ?? ''
  const [u, p] = decodeBasic(c.req.header('authorization'))
  // Evaluate both so timing does not reveal which one was wrong.
  const [userOk, passwordOk] = await Promise.all([safeEqual(u, user), safeEqual(p, password)])
  if (!user || !password || !userOk || !passwordOk) {
    c.header('WWW-Authenticate', `Basic realm="${REALM}"`)
    throw err(401, ErrorCode.UNAUTHORIZED, 'Invalid or missing credentials.')
  }
  await next()
})

/** Serves the OpenAPI 3.1 document at `/docs-json` and Swagger UI at `/docs`, behind `docsGate`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mountDocs(app: OpenAPIHono<any>): void {
  app.use('/docs', docsGate)
  app.use('/docs-json', docsGate)
  app.doc31('/docs-json', {
    openapi: '3.1.0',
    info: {
      title: 'Worddrip API',
      version: VERSION,
      description: 'Telegram vocabulary bot (1000 basic words) on Cloudflare Workers: webhook and admin endpoints.'
    }
  })
  app.get('/docs', (c) => c.html(DOCS_HTML))
}
