# Docs

| File | What it covers |
|---|---|
| [architecture.md](architecture.md) | What the bot does, layers, folders, dependency rules, the HTTP contract, auth, bot state |
| [coding-standards.md](coding-standards.md) | Naming, routes, validation, errors, imports, tooling |
| [ai-instructions.md](ai-instructions.md) | Rules for AI agents: secrets, tests, what "done" means |
| [openspec.md](openspec.md) | Spec-driven workflow, change naming, spec format |
| [deployment.md](deployment.md) | Bindings and secrets, build, deploy, setting the webhook |

Setup and commands are in the root [README.md](../README.md); stack rules for Hono and the `cf` CLI are in [AGENTS.md](../AGENTS.md).

- Package manager: pnpm. Type check: `pnpm typecheck`. Build: `pnpm build`.
- Tests: `pnpm test` (Vitest, `test/**/*.spec.ts`, type-checked by `pnpm typecheck`); call the app with `app.request(...)`, inject the in-memory fakes with `createApp({ bot })` and mock `fetch`. A test never calls the real Telegram, buzz, Supabase or Gemini.
- Done means `pnpm typecheck && pnpm build && pnpm test` pass.
