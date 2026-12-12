# Tasks

## 1. Workflow

- [x] 1.1 `.github/deploy.secrets.env` and the deploy and check steps of `.github/workflows/deploy.yml` (secrets from the repository secrets, `--secrets-file`, missing names listed)
- [x] 1.2 The live link and `version_id` as job outputs, the `production` environment URL, the report's `live_url` (`deploy.yml`)
- [x] 1.3 The "Show the link" summary step and notice (`deploy.yml`)
- [x] 1.4 The Worker name `worddrip` in `cloudflare.config.ts`; example URLs in `gas/` and the webhook route

## 2. Tests

- [x] 2.1 `test/workflow/deploy.spec.ts`: `--secrets-file`, the file against the secret bindings and no literal values, both steps get every secret, the link pattern follows the Worker name and skips the `BUZZ_URL` line, the summary and `version_id`

## 3. Finish

- [x] 3.1 Docs: `docs/deployment.md` (Deploy with GitHub Actions, First deploy), `README.md`, header comment of `deploy.yml`
- [x] 3.2 `pnpm typecheck && pnpm build`
