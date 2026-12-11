# Proposal

## Why

A Worker deploy (a pushed `vX.Y.Z` tag) finishes silently: its result is only visible in the Actions tab. The Apps Script push already reports to Telegram through buzz.

## What Changes

- `.github/workflows/deploy.yml` gains a `notify` job that calls base-hono-buzz's reusable `notify.yml` after `verify` and `deploy`, on every outcome except a skipped run: success with `Deployed <tag>` and the `WORKER_URL` link, the failed stage, or cancelled.
- It receives only `NOTIFY_URL` and the repository secret `NOTIFY_API_KEY` (skipped quietly without it), never the Cloudflare secrets.

## Capabilities

### New Capabilities

None (CI only, `skip_specs: true`).

### Modified Capabilities

None.

## Impact

`.github/workflows/deploy.yml`, `test/workflow/deploy.spec.ts`, `docs/deployment.md`. No app behaviour changes.
