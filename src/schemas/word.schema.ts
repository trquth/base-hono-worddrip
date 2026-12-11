import { z } from '@hono/zod-openapi'

export const lessonWordsParamsSchema = z.object({
  lessonId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,50}$/, 'Must be 1-50 characters of A-Z a-z 0-9 _ -.')
    .openapi({ param: { name: 'lessonId', in: 'path' }, example: 'lesson_id_1' })
})

export const lessonWordsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1).openapi({ param: { name: 'page', in: 'query' }, example: 1 }),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(20)
    .default(10)
    .openapi({ param: { name: 'pageSize', in: 'query' }, example: 10, description: 'At most 20.' })
})

export const lessonSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    viTitle: z.string(),
    sort: z.number(),
    totalWord: z.number()
  })
  .openapi('Lesson')

const wordFields = {
  enWord: z.string(),
  meaning: z.string(),
  phonetic: z.string(),
  sentenceEn: z.string(),
  sentenceVi: z.string(),
  audio: z.string(),
  picture: z.string(),
  enPosition: z.string(),
  category: z.string(),
  categoryTitle: z.string(),
  viCategoryTitle: z.string()
}

export const wordSchema = z.object(wordFields).openapi('Word')

const exampleSchema = z.object({ en: z.string(), vi: z.string() }).openapi('WordExample')

export const nextWordResultSchema = z
  .discriminatedUnion('status', [
    z.object({
      status: z.literal('word'),
      lesson: lessonSchema,
      word: wordSchema,
      pictureUrl: z.string().nullable(),
      example: exampleSchema.nullable()
    }),
    z.object({ status: z.literal('done'), lesson: lessonSchema, total: z.number() }),
    z.object({ status: z.literal('no-lesson') })
  ])
  .openapi('NextWordResult')

export const lessonWordsSchema = z
  .object({
    lesson: lessonSchema,
    currentPage: z.number(),
    totalPages: z.number(),
    words: z.array(z.object({ ...wordFields, pictureUrl: z.string().nullable() }))
  })
  .openapi('LessonWords')

/** Both fields go into the Gemini prompt, so each one is narrow. Other fields are dropped. */
export const wordExampleBodySchema = z
  .object({
    word: z
      .string('Must be a string.')
      .trim()
      .regex(/^[A-Za-z][A-Za-z' -]{0,59}$/, "Must be 1-60 letters, spaces, ' or -.")
      .openapi({ example: 'break time' }),
    // Missing, null, "" or only spaces all mean "not given" (the handler sends Gemini no part of speech).
    partOfSpeech: z
      .string('Must be a string.')
      .trim()
      .regex(/^[A-Za-z ]{0,20}$/, 'Must be up to 20 letters or spaces.')
      .nullable()
      .optional()
      .openapi({
        example: 'noun',
        description: 'Optional; helps Gemini use the word the right way. Leave it out, or send null or "", to give none.'
      })
  })
  .openapi('WordExampleBody')

export const wordExampleResultSchema = z.object({ word: z.string(), example: exampleSchema }).openapi('WordExampleResult')

export const allLessonsSchema = z.object({ total: z.number(), lessons: z.array(lessonSchema) }).openapi('AllLessons')

export const sentWordSchema = z
  .discriminatedUnion('status', [
    z.object({ status: z.literal('sent'), word: z.string() }),
    z.object({ status: z.literal('done'), total: z.number() }),
    z.object({ status: z.literal('no-lesson') })
  ])
  .openapi('SentWord')
