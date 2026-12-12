# Proposal

## Why

The first run of the deploy workflow failed: `cf deploy` cannot take secrets for a Worker that does not exist yet and asks for `--secrets-file`, so the Worker's secrets (set "by hand beforehand" in the old workflow) had nowhere to come from. Once it deployed, the live link it showed was buzz's URL, because `cf deploy` also prints the `BUZZ_URL` binding before the Worker's own URL, and the run had no summary in the style of the Apps Script push.

## What Changes

- `.github/deploy.secrets.env` lists the Worker's secrets as `NAME=${NAME}` references; the deploy step gets each one from the repository secret of the same name and runs `cf deploy --prebuilt --secrets-file .github/deploy.secrets.env`. The check step fails before deploying when one is missing (names only).
- The Worker is named `worddrip` (`cloudflare.config.ts`), served at `https://worddrip.<subdomain>.workers.dev`.
- The live link is read from `cf deploy`'s output, matching only the Worker's own host; the `WORKER_URL` variable is the fallback. It is exposed as the job output `url` (with `version_id`), the `production` environment URL and the Telegram report's link.
- A successful run writes a summary (`### Cloudflare Worker deploy`: version, Worker link, Worker version ID, commit, a `/health` hint) and a notice with the link.

The Telegram report itself stays in `chore-deploy-notify-12-26` (CI only, no spec by design) and is not repeated here.

## Capabilities

### New Capabilities

- `worker-deploy`: what the tag-triggered deploy workflow uploads, links and reports.

### Modified Capabilities

None.

## Impact

`.github/workflows/deploy.yml`, `.github/deploy.secrets.env`, `cloudflare.config.ts`, `test/workflow/deploy.spec.ts`, `docs/deployment.md`, `README.md`. Already implemented and tested; this change records the contract. The repository secrets become the source of truth for the Worker's secrets: every deploy overwrites a value changed only in the Cloudflare dashboard.
