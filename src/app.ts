import { OpenAPIHono } from '@hono/zod-openapi'
import { authMiddleware } from './common/auth/auth.middleware.ts'
import { webhookSecretMiddleware } from './common/auth/webhook-secret.middleware.ts'
import { configureApp } from './common/http/configure-app.ts'
import { mountDocs } from './common/http/docs.ts'
import { validationHook } from './common/http/validation.ts'
import { GeminiExampleRepository } from './repositories/gemini-example.repository.ts'
import { KvStateRepository } from './repositories/kv-state.repository.ts'
import { SupabaseVocabularyRepository } from './repositories/supabase-vocabulary.repository.ts'
import { TelegramChatRepository } from './repositories/telegram-chat.repository.ts'
import { healthRoute } from './routes/health.route.ts'
import { iconRoute } from './routes/icon.route.ts'
import { telegramAdminRoute } from './routes/telegram-admin.route.ts'
import { telegramWebhookRoute } from './routes/telegram-webhook.route.ts'
import { wordsRoute } from './routes/words.route.ts'
import type { BotDeps } from './services/telegram-bot.service.ts'

export type AppEnv = {
  Bindings: Env
  Variables: { bot: BotDeps }
}

export type AppDeps = {
  /** Replaces the repositories built from the environment (tests pass in-memory fakes). */
  bot?: BotDeps
}

const DEFAULT_BUZZ_URL = 'https://buzz.tranquthien.workers.dev'

function createBot(env: Env): BotDeps {
  const state = new KvStateRepository(env.STATE)
  const buzz = { baseUrl: env.BUZZ_URL?.trim() || DEFAULT_BUZZ_URL, apiKey: env.NOTIFY_API_KEY ?? '' }
  return {
    chat: new TelegramChatRepository(env.TELEGRAM_BOT_TOKEN, buzz),
    vocab: new SupabaseVocabularyRepository({ url: env.SUPABASE_URL, apiKey: env.SUPABASE_API_KEY }),
    state,
    // GEMINI_MODEL is the last fallback; the model is chosen from Gemini's list and saved in the same KV namespace.
    examples: new GeminiExampleRepository({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL }, state)
  }
}

export function createApp(deps: AppDeps = {}): OpenAPIHono<AppEnv> {
  const app = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  app.openAPIRegistry.registerComponent('securitySchemes', 'Bearer', { type: 'http', scheme: 'bearer' })
  app.openAPIRegistry.registerComponent('securitySchemes', 'WebhookSecret', {
    type: 'apiKey',
    in: 'header',
    name: 'X-Telegram-Bot-Api-Secret-Token'
  })

  app.use('*', async (c, next) => {
    c.set('bot', deps.bot ?? createBot(c.env))
    await next()
  })

  // Only the health checks that reach Supabase or Gemini need the key; / and /health stay public.
  app.use('/health/supabase', authMiddleware)
  app.use('/health/gemini', authMiddleware)
  app.route('/', healthRoute)
  // The favicon is public too: a fixed SVG, no store, no secret.
  app.route('/', iconRoute)

  // Protected routes are listed explicitly, so health stays public and unknown paths still answer 404.
  app.use('/telegram/webhook', webhookSecretMiddleware)
  app.route('/telegram/webhook', telegramWebhookRoute)
  app.use('/telegram/webhook/*', authMiddleware)
  app.route('/telegram/webhook', telegramAdminRoute)
  app.use('/words/*', authMiddleware)
  app.use('/lessons', authMiddleware)
  app.use('/lessons/*', authMiddleware)
  app.route('/', wordsRoute)

  mountDocs(app)

  return configureApp(app)
}
