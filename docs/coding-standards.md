# Coding standards

## Files and names

| Kind | File | Export |
|---|---|---|
| Route | `src/routes/x.route.ts` | `xRoute` (an `OpenAPIHono` instance) |
| Service | `src/services/x.service.ts` | named functions, no classes |
| Repository | `src/repositories/x.repository.ts` | `XRepository` (abstract) + implementations, e.g. `SupabaseXRepository` in `supabase-x.repository.ts` |
| Fake | `src/common/testing/fakes.ts` | `InMemoryXRepository` |
| Client | `src/lib/x.ts` | named functions (external API clients only) |
| Shared HTTP code | `src/common/http/x.ts` | `ok`, `err`, `ErrorCode`, `validationHook`: import these, never rebuild a response or error by hand |
| Middleware | `src/common/auth/x.middleware.ts` | `xMiddleware` |
| Schema | `src/schemas/x.schema.ts` | `xSchema` |
| Test | `test/<area>/<name>.spec.ts` | |

## Services and repositories

- A service takes the abstract repositories as arguments (`nextWord(vocab, state, chatId)`); it never imports a concrete repository, `lib/*`, `c` or `env`.
- Repositories contain no business rules. Routes reach them only through `c.var.bot`.
- Tests inject the in-memory fakes with `createApp({ bot })`.

## Routes

- Define every route with `createRoute` and register it with `.openapi(route, handler)` on an `OpenAPIHono<AppEnv>({ defaultHook: validationHook })`; the request schema (`src/schemas/`) is the validation and the docs. Document responses with the helpers in `src/common/http/openapi.ts`, and add `security` to protected routes.
- Validate every body, query and param with a schema; never read raw JSON in a handler.
- Return through `ok(c, data, 200)`; never build a failure body by hand.
- Compose routes with `app.route('/x', xRoute)`.

## Errors

- Throw the project's `err(status, ErrorCode.X, 'Message.')`; `app.onError` shapes the body.
- Every new failure case gets an `ErrorCode` (if no existing one fits) and a test.
- Wrong credentials of any kind answer the same status, code and message.

## TypeScript

- ESM, strict. `types: []` is set, so no Node globals: use Web APIs (`fetch`, `crypto.subtle`, `URL`) only.
- Relative imports include the extension (`./x.ts`), as `allowImportingTsExtensions` is on.
- `import type` for types (`verbatimModuleSyntax`). No `any` in `src/`.
- Dependencies are Workers-compatible; do not add packages that need Node built-ins.

## Outbound HTTP

- Call Telegram, buzz, Supabase RPC and Gemini only through `httpRequest` (`src/common/http/http-client.ts`): timeout, JSON in and out, and an `HttpClientError` that carries no URL. A client in `src/lib/` maps failures to an `AppError`; it never lets a raw fetch error escape. The one other `fetch` is the picture `HEAD` check (`urlExists`), which swallows every error and returns `false`.

## Telegram messages

- Messages are sent through buzz (`lib/buzz.ts`, `sendTelegramMessage`); the Bot API calls left (answer a button, the webhook) are one function per method in `lib/telegram.ts`. The bot token is in the Bot API URL and in buzz's request body, so it never appears in an error, log or response.
- Bot text is MarkdownV2. Every dynamic value (titles, words, sentences, phonetics) goes through `escapeMarkdownV2`; literal punctuation in a template is written escaped (`\\-`, `\\.`, `\\!`, `\\(`). Button labels are plain text and need no escaping.
- Button `callback_data` is at most 64 bytes: a lesson button is `lesson_<id>`, so lesson ids must stay short.
- Adding a button: a key in `src/constants/telegram-keys.ts`, the button in `telegram-template.service.ts`, a case in `handleCallback` (`telegram-bot.service.ts`), a test in `test/services/bot.spec.ts`, and a row in the behaviour table in [architecture.md](architecture.md).
