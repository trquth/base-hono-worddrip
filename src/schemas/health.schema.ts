import { z } from '@hono/zod-openapi'

export const vocabularyCheckSchema = z
  .object({
    status: z.literal('connected'),
    empty: z.boolean().openapi({ description: 'Supabase answered but has no lessons, or the first lesson has no words.' }),
    lessonPages: z.number().openapi({ description: 'Pages of lessons at one lesson per page, so the number of lessons.', example: 12 }),
    sample: z
      .object({
        lessonId: z.string(),
        lessonTitle: z.string(),
        word: z.string().nullable(),
        pictureFound: z.boolean()
      })
      .nullable(),
    durationMs: z.number().openapi({ example: 312 })
  })
  .openapi('VocabularyCheck')

export const geminiCheckSchema = z
  .object({
    status: z.literal('connected'),
    model: z.string().openapi({ description: 'The model the next example tries first, which Gemini found.', example: 'gemini-3.5-flash-lite' }),
    displayName: z.string().nullable().openapi({ description: "The model's name as Gemini shows it." }),
    candidates: z
      .array(z.string())
      .openapi({ description: 'The models tried in turn: stable Flash-Lite, then Flash, newest first, then GEMINI_MODEL.', example: ['gemini-3.5-flash-lite', 'gemini-3-flash-lite', 'gemini-3.5-flash'] }),
    discoveredAt: z.string().nullable().openapi({ description: 'When the model list was read from Gemini; null when it could not be.' }),
    durationMs: z.number().openapi({ example: 180 })
  })
  .openapi('GeminiCheck')
