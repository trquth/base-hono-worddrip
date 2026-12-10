import type { Hook } from '@hono/zod-openapi'
import { ErrorCode, err } from './error-code.ts'

/** OpenAPIHono `defaultHook`: every invalid field becomes `{ field, issue }` in a 422 VALIDATION_ERROR. */
// `any` is what OpenAPIHono's own `defaultHook` type uses: the hook is shared by every app and route.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const validationHook: Hook<any, any, any, any> = (result) => {
  if (result.success) return
  const details = result.error.issues.map((i) => ({
    field: i.path.map(String).join('.') || '(body)',
    issue: i.message
  }))
  throw err(422, ErrorCode.VALIDATION_ERROR, details[0]?.issue ?? 'Invalid request.', { details })
}
