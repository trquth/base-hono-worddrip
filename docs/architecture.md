# Architecture

A Hono app on Cloudflare Workers that runs the Worddrip Telegram bot. It replaces the Google Apps Script project `base_gas_typescript`: `doPost` became `POST /telegram/webhook`, `doGet?method=setWebhook|checkWebhook` became `POST /telegram/webhook/set` and `GET /telegram/webhook/info`, Script Properties became Workers KV, and `UrlFetchApp` became `fetch` through `httpRequest`.

## Bot behaviour

| Input | Result |
|---|---|
| message `/all_lessons` (also `/all_lessons@Bot`) | first page of lessons (10 per page, two buttons per row, then Previous / `n / total` / Next) |
| button `lesson_next_page`, `lesson_previous_page` | next or previous lesson page (never below page 1; past the last page shows a Reload button) |
| button `back_to_lessons`, `lesson_reload_action` | first page of lessons |
| button `lesson_<id>` | selects the lesson, sends the lesson card with Back / Start Learning |
| button `start_learning`, `next_word` | next word of the selected lesson as a photo card (text card if the picture is missing), with a Gemini-written example and its Vietnamese translation (`✨ Ex.` / `🇻🇳`, replacing the dictionary `📝 Ex.` line) when Gemini is on and answers (otherwise the card keeps the dictionary `📝 Ex.` line and has no AI lines, logged as `GEMINI_ERROR`); each word is shown once per lesson (shown words are saved, a repeated word is skipped, and returning to a lesson resumes where it stopped); after the last word it sends "🏆 Great job! You finished all *N* words of *Title*" with ⬅️ Back to Lessons / 🔁 Review again; with no lesson selected it asks for `/all_lessons` |
| button `review_lesson` | clears the selected lesson's shown words and sends its first word (other lessons keep theirs) |
| button `no_action`, `remember_word`, anything else | acknowledged, nothing sent (`remember_word` was never implemented in the GAS version either) |

Every button press is acknowledged with `answerCallbackQuery`. **Only the chat in `TELEGRAM_CHAT_ID` is served**: updates from any other chat are acknowledged and ignored (the GAS version always replied to a hard-coded id). Messages are Telegram MarkdownV2; every dynamic value is escaped with `escapeMarkdownV2`.

## Layers

```
routes → services → repositories (abstract ports)
   ↘ common/ (http, auth)   ├─ VocabularyRepository → SupabaseVocabularyRepository → lib/supabase.ts (PostgREST RPC + storage)
                            ├─ ChatRepository       → TelegramChatRepository       → lib/buzz.ts (send), lib/telegram.ts (answer a button)
                            ├─ StateRepository      → KvStateRepository            (Workers KV binding STATE)
                            ├─ ExampleRepository    → GeminiExampleRepository      → lib/gemini.ts (list models, generateContent); saves the model through StateRepository
                            └─ In-memory fakes of all four (common/testing/fakes.ts, tests)

app.ts builds the four repositories per request from c.env (or takes createApp({ bot }) in tests) and puts them on c.var.bot
```

This is the repository-service pattern: routes are thin, **services hold the rules and depend only on the abstract repositories**, and a repository hides the store or channel. The layout is **by layer, not by feature**.

| Folder | Holds | Rules |
|---|---|---|
| `src/index.ts` | the Worker entrypoint | `export default createApp()`. `cloudflare.config.ts` loads it. |
| `src/app.ts` | `createApp(deps?)` | Injects `c.var.bot` (`BotDeps`: `chat`, `vocab`, `state`, `examples`), mounts the routes and the two auth middlewares. |
| `src/routes/` | `x.route.ts` (`health`, `icon`, `telegram-webhook`, `telegram-admin`, `words`) | `OpenAPIHono<AppEnv>` sub-apps built with `createRoute`. Thin: validate, call a service or a `lib/` function, return `ok(...)`. |
| `src/repositories/` | `x.repository.ts` | One abstract class per port plus its implementation(s). No business rules; they throw `AppError` for failures. |
| `src/services/` | `x.service.ts` | Rules: `lesson.service.ts` and `word.service.ts` (paging and selection, state per chat), `telegram-template.service.ts` (messages and keyboards), `telegram-bot.service.ts` (`handleUpdate`, the dispatcher); `word.service.ts` also builds the words API data (`nextWordCard`, `getLessonWords`, `wordCard`); `health.service.ts` (`checkVocabulary`, the Supabase check; `checkGemini`, the Gemini check). Plain functions that take the abstract repositories as arguments; they never read `c`, `env` or `lib/*`. |
| `src/lib/` | `telegram.ts`, `buzz.ts`, `supabase.ts`, `gemini.ts` | External clients, built on `httpRequest`, no Hono imports. Failures are fixed-message 502s (`TELEGRAM_ERROR`, `SUPABASE_ERROR`, `GEMINI_ERROR`) that never contain the bot token, URL or key; `SUPABASE_ERROR` adds a safe `reason`, `upstreamStatus` and code-like `upstreamCode`. |
| `src/models/` | `vocabulary.ts` | Plain types: `LessonModel`, `WordModel`, paging and keyboard types. |
| `src/constants/` | `telegram-keys.ts` | Button `callback_data` keys, page sizes. |
| `src/schemas/` | `x.schema.ts` | Zod request and response schemas (`telegramUpdateSchema`, `word.schema.ts`). |
| `src/common/http/` | envelope, error codes, validation, error handler, `httpRequest`, OpenAPI helpers, docs, the app icon (`icon.ts`) | Shared by every route; import it, never rebuild a response or error by hand. |
| `src/common/auth/` | `auth.middleware.ts`, `webhook-secret.middleware.ts`, `safe-equal.ts` | The bearer and webhook-secret checks and the constant-time `safeEqual`. |
| `src/common/case.ts` | `keysToCamel` | Supabase answers in snake_case; repositories convert it. |
| `src/common/testing/` | `fakes.ts` | `InMemoryChatRepository`, `InMemoryStateRepository`, `InMemoryVocabularyRepository`, `InMemoryExampleRepository`. |
| `test/` | `*.spec.ts` | See [coding-standards.md](coding-standards.md). |

Use the generated `Env` type (`pnpm typecheck` regenerates it from `cloudflare.config.ts`); never hand-write the bindings type.

## Delivery through buzz

Every message and word card is sent through the buzz notifier (base-hono-buzz, `BUZZ_URL`): `lib/buzz.ts` posts `{ botToken, text, parseMode: "MarkdownV2", photoUrl?, buttons: [[{ text, callbackData }], …] }` to `POST /notify/telegram/me` with `Authorization: Bearer <NOTIFY_API_KEY>`. That route has no chat id: buzz always sends to its own owner chat (its `TELEGRAM_CHAT_ID`), which **must be the same chat as Worddrip's `TELEGRAM_CHAT_ID`**; Worddrip's `TELEGRAM_CHAT_ID` is only the whitelist for incoming updates and the key of the per-chat state. With `photoUrl` the text is the caption (at most 1024 characters). Buzz sends it with Worddrip's own bot, so button presses still come to `/telegram/webhook`. `answerCallbackQuery`, `setWebhook` and `getWebhookInfo` stay direct Bot API calls (`lib/telegram.ts`): buzz has none of them.

- `NOTIFY_API_KEY` empty or `disabled`: nothing is sent (503 `NOT_CONFIGURED`, logged by the webhook, which still answers 200).
- Any buzz failure (unreachable, 401, 422, 503 no owner chat, Telegram rejecting the message) is 502 `TELEGRAM_ERROR` "Could not reach Telegram.", with `upstreamStatus` (buzz's HTTP status) and `upstreamCode` (buzz's error code, only when it looks like one) when buzz answered, and buzz's `retryAfterSeconds` passed on. Buzz having no owner chat (503 `NOT_CONFIGURED`) is the same 502 with `upstreamCode` `NOT_CONFIGURED`. The bot token and the key never appear in an error.
- Both Workers are on `tranquthien.workers.dev`, and Cloudflare refuses a Worker's fetch to another Worker on the same zone (error 1042), so `cloudflare.config.ts` sets the compatibility flag `global_fetch_strictly_public`. Removing it makes every message fail with `upstreamStatus` 403 or similar and no `upstreamCode`.

## Scheduler (gas/)

`gas/Code.gs` is a Google Apps Script whose daily time triggers (7, 11, 14, 17 and 21 h, Vietnam time) call `POST /words/send` with the `API_KEY`, so a word arrives without pressing anything. Its `API_KEY` and `WORKER_URL` constants have no default and no Script Property: the push stamps them into the pushed copy from the repository secret `API_KEY` and the repository variable (or secret) `WORKER_URL`, fails when either is empty, and the script throws while one is empty (nothing is committed in the file; the key is readable by anyone who can open the Apps Script project); `checkSetup` calls `/health` and `/health/supabase` and sends nothing. `.github/workflows/gas.yml` pushes it with clasp (`pnpm gas:push`); see [gas/README.md](../gas/README.md).

## AI examples

Each word card asks Gemini (`POST generativelanguage.googleapis.com/v1beta/models/<model>:generateContent`, key in the `x-goog-api-key` header, 8 s timeout, JSON response schema `{ en, vi }`) for one short beginner (CEFR A1-A2) sentence using the word, set preferably in the topic of the word's lesson (`categoryTitle`), in a situation from daily life, communication or a question, otherwise in whichever topic fits the word best (daily life, communication, questions, family and friends, school, travel, health, hobbies or work) (a simple everyday situation when none fits; `POST /words/example` has no lesson, so it uses the broad topics; the topics are `EXAMPLE_TOPICS` in `src/lib/gemini.ts`), and its Vietnamese translation. The call runs in parallel with the picture check. It is never required: a key that is empty or `disabled` sends nothing, and any failure (rate limit, timeout, unusable answer) is logged as `GEMINI_ERROR` only and the card is sent as before. Examples are not cached, so the free tier's daily limit is roughly the number of cards a day (plus calls to `POST /words/example`).

**Model choice** (`GeminiExampleRepository`, helpers in `src/lib/gemini.ts`): once a day it lists the models the key may use (`GET v1beta/models`, no generation quota) and `rankModels` keeps the stable text models named exactly `gemini-<version>-flash-lite` or `gemini-<version>-flash` (no `-preview`, `-exp`, `-latest`, `-001`, `-tts`...): Flash-Lite newest first, then Flash newest first, then `GEMINI_MODEL` as the last fallback. Right after that refresh the newest model is tried first, so a new release is used the same day; between refreshes the model that last answered is tried first. A model problem (`isModelProblem`: 404, 429 (free quotas are per model), 5xx, timeout, unreachable) moves on to the next model, at most 3 per example (so at worst about 24 s); a wrong key (`unauthorized`) or a 4xx about the request fails at once. The model that answers is saved in KV (`gemini-model`, below), written only when it changes. When the list cannot be read it uses the saved list, or `GEMINI_MODEL` alone, and asks again on the next call; a wrong key while listing fails at once.

`POST /words/example` uses the same client for any word sent in its body. There the example is the whole answer, so a failure is reported (502 `GEMINI_ERROR`, or 503 `NOT_CONFIGURED` when Gemini is off) instead of being swallowed. Both body fields go into the prompt, so the schema allows only letters, spaces, `'` and `-`; any other field is dropped.

## Bot state

Keys in the `STATE` KV namespace, all per chat id (JSON values), so chats never share a position:

| Key | Value |
|---|---|
| `lesson-paging:<chatId>` | `{ currentPage, totalPages }` of the lesson list |
| `selected-lesson:<chatId>` | the selected `LessonModel` |
| `word-progress:<chatId>:<lessonId>` | `{ currentPage, totalPages, seen }` for one lesson (one word per page); `seen` holds each shown word (`enWord` trimmed, lower case) so none is shown twice. Kept per lesson, so switching lessons loses nothing; Review again resets it to `{ currentPage: 0, totalPages: 0, seen: [] }`; `/words/next` and `/words/send` reset every lesson's entry this way (and select lesson 1) once the last lesson is finished |

Bot-wide (not per chat):

| Key | Value |
|---|---|
| `gemini-model` | `{ model, candidates, discoveredAt }`: the Gemini model that last answered, the ranked models from the last model list, and when that list was read (`""` when it could not be, so it is read again) |

KV is eventually consistent across locations; for a single-user bot that is fine. If concurrent presses on several locations ever matter, move state to a Durable Object or D1.

## HTTP contract

- **Success**: `{ success: true, data, message, timestamp }` through `ok(c, data)`.
- **Failure**: `{ success: false, error: { code, message, details?, ...extra }, timestamp }` with a stable `ErrorCode` (`TELEGRAM_ERROR`, `SUPABASE_ERROR`, `GEMINI_ERROR`, `NOT_CONFIGURED`, `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `UNPROCESSABLE`, `INTERNAL_ERROR`); callers branch on `code`. `err(status, code, message, extra?)` builds it; `retryAfterSeconds` also sets `Retry-After`.
- **Validation**: 422 `VALIDATION_ERROR` with `error.details: [{ field, issue }]`; a body that is not JSON is also 422.
- Unknown route: 404 `NOT_FOUND`. Unexpected errors: 500 `INTERNAL_ERROR` "Something went wrong.", logged with their stack.
- **The webhook is the exception to "errors are errors"**: once the secret and body are valid, `POST /telegram/webhook` always answers 200 (`{ handled }`) and logs a failure while answering, because any non-2xx makes Telegram redeliver the same update.

## Routes

| Method and path | Auth | Notes |
|---|---|---|
| GET `/`, GET `/health` | public | `{ status: "ok", version }` |
| GET `/favicon.svg`, GET `/favicon.ico` | public | the app icon (a drop holding a "w", `src/common/http/icon.ts`) as `image/svg+xml`, cached a day; hidden from the API docs. Browsers request `/favicon.ico` by themselves, so tabs on the Worker show it (`/docs` keeps Swagger's icon) (Safari needs a PNG and ignores it) |
| GET `/health/supabase` | bearer `API_KEY` | reads the first lesson, its first word and that word's picture, as the bot does (`checkVocabulary`). Connected: 200 `{ status: "connected", empty, lessonPages, sample: { lessonId, lessonTitle, word, pictureFound } \| null, durationMs }` (`empty` when there are no lessons or words). Failed: 503 `SUPABASE_ERROR` "Could not connect to Supabase." with `status: "error"`, `step` (`lessons`/`words`), `reason` (`not_configured`, `unauthorized`, `not_found`, `timeout`, `unreachable`, `invalid_response`, `http_error`), a fixed `hint`, and `upstreamStatus` / a code-like `upstreamCode` (e.g. `PGRST202`) when Supabase answered. A missing picture is only `pictureFound: false`; the URL and key never appear |
| GET `/health/gemini` | bearer `API_KEY` | picks the model the next example tries first (Model choice, above; the list is read when the saved one is older than a day, nothing is saved) and looks it up with `GEMINI_API_KEY` (`checkGemini`; `GET models/<model>`, so nothing is generated and no generation quota is spent). Connected: 200 `{ status: "connected", model, displayName, candidates, discoveredAt, durationMs }`. Failed: 503 `GEMINI_ERROR` "Could not connect to Gemini." with `status: "error"`, `reason` (`unauthorized`, `model_not_found`, `rate_limited`, `timeout`, `unreachable`, `invalid_response`, `http_error`), a fixed `hint`, and `upstreamStatus` / a code-like `upstreamCode` (e.g. `API_KEY_INVALID`) when Google answered. Gemini off (key empty or `disabled`): 503 `NOT_CONFIGURED` "Gemini is not configured.". It does not detect a used-up daily generation quota (examples fall back to the next model for that). The key and URL never appear |
| POST `/telegram/webhook` | `X-Telegram-Bot-Api-Secret-Token` = `TELEGRAM_WEBHOOK_SECRET` | a Telegram `Update`; answers `{ handled }` |
| POST `/telegram/webhook/set` | bearer `API_KEY` | body `{ url? }` (https); default is this Worker's `/telegram/webhook`; calls `setWebhook` with the secret token and `allowed_updates: [message, callback_query]`; answers `{ url }` |
| GET `/telegram/webhook/info` | bearer `API_KEY` | `{ url, pendingUpdateCount, lastErrorMessage }` from `getWebhookInfo` |
| POST `/words/next` | bearer `API_KEY` | the next word of `TELEGRAM_CHAT_ID`'s selected lesson as data (`nextWordCard`; with no lesson selected it selects the first lesson); when that lesson is finished it moves on to the next lesson (store order, a finished or empty one skipped), and after the last word of the last lesson every lesson's progress is cleared and it starts again from lesson 1 (`nextWordInCourse`): `{ status: "word", lesson, word, pictureUrl, example }` (`lesson` is the word's lesson, now selected), `{ status: "done", lesson, total }` (only when no lesson has a word) or `{ status: "no-lesson" }` (only when there are no lessons). Saves progress like the Next Word button; sends nothing to Telegram; `example` is null when Gemini is off or fails |
| POST `/words/send` | bearer `API_KEY` | sends the next word to `TELEGRAM_CHAT_ID` as the Next Word button sends a card (`sendNextWord`; with no lesson selected it selects the first lesson): card, AI example, buttons, progress saved. Unlike the button it never stops at a lesson's end: when that lesson is finished it moves on to the next lesson (store order, a finished or empty one skipped), and after the last word of the last lesson every lesson's progress is cleared and it starts again from lesson 1 (`nextWordInCourse`). The lesson-done message only when no lesson has a word, the pick-a-lesson message only when there are no lessons. Answers `{ status: "sent", word }`, `{ status: "done", total }` or `{ status: "no-lesson" }`. Unlike the webhook, failures are returned: 502 `TELEGRAM_ERROR` / `SUPABASE_ERROR`, 503 `NOT_CONFIGURED` without `NOTIFY_API_KEY`. Called by the Apps Script scheduler |
| GET `/lessons` | bearer `API_KEY` | every lesson in the store's order (`getAllLessons`, read 100 per Supabase call): `{ total, lessons: [{ id, title, viTitle, sort, totalWord }] }`. Read-only (the bot's lesson-list position is untouched). Supabase failing is 502 `SUPABASE_ERROR` with `reason` |
| GET `/lessons/{lessonId}/words` | bearer `API_KEY` | query `page` (default 1), `pageSize` (1-20, default 10); `{ lesson, currentPage, totalPages, words: [{ ...word, pictureUrl }] }` (`getLessonWords`). Read-only (no progress, no Gemini). Unknown lesson 404 `NOT_FOUND` "Lesson not found."; bad id or query 422 |
| POST `/words/example` | bearer `API_KEY` | body `{ word, partOfSpeech? }` (word: 1-60 letters, spaces, `'`, `-`; partOfSpeech: up to 20 letters or spaces, optional, and missing, `null`, `""` or only spaces all mean none; other fields are dropped); asks Gemini for one example of any word (`generateWordExample`) and answers `{ word, example: { en, vi } }`. Gemini failing is 502 `GEMINI_ERROR`; Gemini off is 503 `NOT_CONFIGURED` "Gemini is not configured."; a bad body is 422 |
| GET `/docs`, `/docs-json` | off unless `SWAGGER_ENABLED=true`, then Basic auth (none on localhost) | Swagger UI and the OpenAPI 3.1 document; the page links Swagger's own favicons (same CDN as its CSS and JS), so its tab shows the Swagger icon, not the app icon |

## Auth

- The webhook is protected by Telegram's secret-token header; the admin routes (`/telegram/webhook/set`, `/info`, `/words/*`, `/lessons`, `/lessons/*`, `/health/supabase`, `/health/gemini`) by the bearer key. They are separate secrets and neither opens the other's routes. Both compare in constant time (`safeEqual`, SHA-256 of both sides), give one identical 401 for every failure, run before body validation, and fail closed when the secret is unset or empty.
- Protected paths are listed explicitly in `src/app.ts` so unknown paths still answer 404.
- `TELEGRAM_BOT_TOKEN`, `NOTIFY_API_KEY`, `SUPABASE_API_KEY`, `GEMINI_API_KEY` and the secrets above are server-side bindings; no value appears in a response, log or error.
