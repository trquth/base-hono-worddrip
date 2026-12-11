# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Worddrip

A Hono app on Cloudflare Workers: a Telegram bot that teaches the "1000 basic words" vocabulary. It is the Cloudflare port of `base_gas_typescript` (Google Apps Script). Telegram calls the Worker's webhook; the Worker reads lessons and words from Supabase, keeps each chat's position in Workers KV, and answers with lesson lists, a lesson card and word cards (inline buttons).

@docs/README.md
@docs/architecture.md
@docs/coding-standards.md
@docs/ai-instructions.md
@docs/deployment.md
@docs/openspec.md
@AGENTS.md

## Commands

This project uses **pnpm**; `AGENTS.md` writes commands for npm, so translate them.

- `pnpm install`
- `pnpm typecheck`: `cf workers types && tsc`; also regenerates `.cloudflare/types` (`Env`), so run it after editing `cloudflare.config.ts`
- `pnpm build`: `cf build`
- `pnpm run deploy`: `cf deploy` (plain `pnpm deploy` is a different built-in pnpm command)
- `pnpm start:dev`: `cf dev`, humans only
- `pnpm test`: Vitest (`vitest run`); a single file: `pnpm test test/services/bot.spec.ts`; a single test: add `-t "<name>"`
- `pnpm generate:key`: print a new random key, for `API_KEY` or `TELEGRAM_WEBHOOK_SECRET` (writes nothing)
- `pnpm release [patch|minor|major|x.y.z] [--dry-run]`: bumps, commits, tags and pushes main and the tag, which deploys (`scripts/release.sh`). Never run it without `--dry-run` unless the user asked: it pushes to origin
- `pnpm gas:push [--watch]`: starts the GitHub workflow that pushes `gas/` to Google Apps Script (`scripts/push-gas.sh`); it acts on origin/main, so only run it when the user asks
- `pnpm manage [action]`: interactive menu over the commands above (`scripts/manage.sh`)
- No linter is configured yet.

## Rules

1. **Read the rule files above that touch your task before you start.**
2. **Keep them true.** If a task changes the architecture, coding rules, bindings or deployment, update the matching file in `docs/` as part of the task.
3. **Keep `README.md` current** whenever setup, commands, env vars or routes change.
