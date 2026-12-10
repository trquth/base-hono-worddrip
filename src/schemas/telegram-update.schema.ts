import { z } from '@hono/zod-openapi'

const chat = z.object({ id: z.number() })

/** The parts of a Telegram `Update` the bot reads: a text message or a button press. Everything else is dropped. */
export const telegramUpdateSchema = z
  .object({
    update_id: z.number(),
    message: z.object({ chat, text: z.string().optional() }).optional(),
    callback_query: z
      .object({ id: z.string(), data: z.string().optional(), message: z.object({ chat }).optional() })
      .optional()
  })
  .openapi('TelegramUpdate')

export type TelegramUpdate = z.infer<typeof telegramUpdateSchema>
