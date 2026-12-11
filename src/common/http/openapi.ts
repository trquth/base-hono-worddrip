import { z } from '@hono/zod-openapi'

/** `{ success: true, data, message, timestamp }`, documented for a given `data` schema. */
export const successEnvelopeSchema = <T extends z.ZodType>(data: T) =>
  z.object({
    success: z.literal(true),
    data,
    message: z.string().openapi({ example: 'OK' }),
    timestamp: z.string().openapi({ example: '2026-12-09T10:00:00.000Z' })
  })

/** `{ success: false, error: { code, message, details?, ... }, timestamp }`. */
export const errorEnvelopeSchema = z.object({
  success: z.literal(false),
  error: z
    .object({
      code: z.string().openapi({ example: 'VALIDATION_ERROR' }),
      message: z.string(),
      details: z.array(z.object({ field: z.string(), issue: z.string() })).optional()
    })
    .catchall(z.unknown()),
  timestamp: z.string().openapi({ example: '2026-12-09T10:00:00.000Z' })
})

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: errorEnvelopeSchema } }
})

/** A 200 response carrying the success envelope. */
export const okResponse = <T extends z.ZodType>(data: T, description = 'Success') => ({
  description,
  content: { 'application/json': { schema: successEnvelopeSchema(data) } }
})

export const unauthorizedResponse = errorResponse('Missing or invalid credentials (`UNAUTHORIZED`).')
export const validationResponse = errorResponse('Invalid request body (`VALIDATION_ERROR`, with `error.details`).')
export const telegramErrorResponse = errorResponse('Telegram rejected or could not receive the call (`TELEGRAM_ERROR`).')
export const notConfiguredResponse = errorResponse('A required server binding is not set (`NOT_CONFIGURED`).')
export const notFoundResponse = errorResponse('The resource does not exist (`NOT_FOUND`).')
export const supabaseErrorResponse = errorResponse('The vocabulary store failed (`SUPABASE_ERROR`).')
export const geminiErrorResponse = errorResponse('Gemini could not write the example (`GEMINI_ERROR`).')
export const supabaseUnavailableResponse = errorResponse(
  'Supabase could not be read (`SUPABASE_ERROR`), with `status: "error"`, `step`, `reason`, `hint`, and `upstreamStatus` / `upstreamCode` when Supabase answered.'
)
export const geminiUnavailableResponse = errorResponse(
  'Gemini could not be reached (`GEMINI_ERROR`, with `status: "error"`, `reason`, `hint`, and `upstreamStatus` / `upstreamCode` when Google answered), or it is turned off (`NOT_CONFIGURED`).'
)
