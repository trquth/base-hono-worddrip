import type { Hono } from 'hono'
import { errorHandler, notFoundHandler } from './error-handler.ts'

/**
 * Everything every app built here shares: the 404 and error handlers.
 * `createApp` calls it, so tests boot the same behavior. (No CORS: this Worker is called server to server.)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function configureApp<A extends Hono<any, any, any>>(app: A): A {
  app.notFound(notFoundHandler)
  app.onError(errorHandler)
  return app
}
