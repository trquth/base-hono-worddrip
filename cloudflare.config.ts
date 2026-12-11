import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'base-hono-worddrip',
    compatibilityDate: '2026-10-06',
    // worddrip and buzz share the tranquthien.workers.dev zone: without this flag Cloudflare refuses a Worker's fetch
    // to another Worker on the same zone (error 1042), so every message sent through buzz would fail.
    compatibilityFlags: ['global_fetch_strictly_public'],
    entrypoint,
    env: {
      // Per-chat bot state (current lesson page, selected lesson, word position).
      STATE: bindings.kv(),
      // Secrets: local values go in .env (see .env.example).
      TELEGRAM_BOT_TOKEN: bindings.secret(),
      // The only chat the bot answers; updates from any other chat are ignored.
      TELEGRAM_CHAT_ID: bindings.secret(),
      // Messages are sent through the buzz notifier (POST /notify/telegram/messages) with its NOTIFY_API_KEY.
      NOTIFY_API_KEY: bindings.secret(),
      BUZZ_URL: bindings.text('https://buzz.tranquthien.workers.dev'),
      // Sent by Telegram in X-Telegram-Bot-Api-Secret-Token on every webhook call; also given to setWebhook.
      TELEGRAM_WEBHOOK_SECRET: bindings.secret(),
      // Vocabulary store: project URL (https://<ref>.supabase.co) and its anon key.
      SUPABASE_URL: bindings.secret(),
      SUPABASE_API_KEY: bindings.secret(),
      // Gemini (Google AI Studio, free tier) writes an example sentence on each word card; "disabled" turns it off.
      GEMINI_API_KEY: bindings.secret(),
      GEMINI_MODEL: bindings.text('gemini-3.5-flash-lite'),
      // Bearer key for the admin endpoints (/telegram/webhook/set, /telegram/webhook/info).
      API_KEY: bindings.secret(),
      // API docs (/docs, /docs-json): off unless SWAGGER_ENABLED is "true"; then behind Basic auth.
      SWAGGER_ENABLED: bindings.secret(),
      SWAGGER_USER: bindings.secret(),
      SWAGGER_PASSWORD: bindings.secret()
    }
  }
})
