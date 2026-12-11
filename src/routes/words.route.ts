import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import type { AppEnv } from '../app.ts'
import { ok } from '../common/http/envelope.ts'
import { ErrorCode, err } from '../common/http/error-code.ts'
import {
  notFoundResponse,
  okResponse,
  supabaseErrorResponse,
  unauthorizedResponse,
  validationResponse
} from '../common/http/openapi.ts'
import { validationHook } from '../common/http/validation.ts'
import type { LessonModel } from '../models/vocabulary.ts'
import {
  lessonWordsParamsSchema,
  lessonWordsQuerySchema,
  lessonWordsSchema,
  nextWordResultSchema
} from '../schemas/word.schema.ts'
import { getLessonWords, nextWordCard } from '../services/word.service.ts'

/** Only the documented lesson fields; the store may add paging fields. */
const toLesson = ({ id, title, viTitle, sort, totalWord }: LessonModel) => ({ id, title, viTitle, sort, totalWord })

const nextRoute = createRoute({
  method: 'post',
  path: '/words/next',
  tags: ['Words'],
  summary: "Next word of the chat's lesson",
  description:
    "The word the bot's Next Word button would send for `TELEGRAM_CHAT_ID`, with its picture URL and AI example " +
    '(null when Gemini is off or fails). It saves the progress exactly as the button does; nothing is sent to Telegram. ' +
    '`status` is `word`, `done` (every word of the lesson has been shown) or `no-lesson` (pick one with /all_lessons).',
  security: [{ Bearer: [] }],
  responses: {
    200: okResponse(nextWordResultSchema, 'The next word, or why there is none.'),
    401: unauthorizedResponse,
    502: supabaseErrorResponse
  }
})

const lessonWordsRoute = createRoute({
  method: 'get',
  path: '/lessons/{lessonId}/words',
  tags: ['Words'],
  summary: "One page of a lesson's words",
  description: "Read-only: the lesson's words with their picture URLs (null when missing). It never changes the chat's progress.",
  security: [{ Bearer: [] }],
  request: { params: lessonWordsParamsSchema, query: lessonWordsQuerySchema },
  responses: {
    200: okResponse(lessonWordsSchema, 'The page; `words` is empty past the last page.'),
    401: unauthorizedResponse,
    404: notFoundResponse,
    422: validationResponse,
    502: supabaseErrorResponse
  }
})

export const wordsRoute = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  .openapi(nextRoute, async (c) => {
    const { vocab, state, examples } = c.var.bot
    const card = await nextWordCard(vocab, state, examples, c.env.TELEGRAM_CHAT_ID)
    return ok(c, card.status === 'no-lesson' ? card : { ...card, lesson: toLesson(card.lesson) }, 200)
  })
  .openapi(lessonWordsRoute, async (c) => {
    const { lessonId } = c.req.valid('param')
    const { page, pageSize } = c.req.valid('query')
    const result = await getLessonWords(c.var.bot.vocab, lessonId, page, pageSize)
    if (!result) throw err(404, ErrorCode.NOT_FOUND, 'Lesson not found.')
    return ok(c, { ...result, lesson: toLesson(result.lesson) }, 200)
  })
