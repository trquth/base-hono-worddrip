# Proposal

## Why

The GAS project stored the Supabase URL as `https://<ref>.supabase.co/rest/v1`. Copied into `SUPABASE_URL`, it made every read go to `/rest/v1/rest/v1/rpc/...`, which Supabase answers 404, so the bot and `GET /health/supabase` failed with 502 `SUPABASE_ERROR`.

## What Changes

- `src/lib/supabase.ts` accepts `SUPABASE_URL` with or without a trailing `/rest/v1` (and trailing slashes or spaces): the RPC and picture URLs are built from the same project base either way.

## Capabilities

### New Capabilities

- `supabase-client`: building the Supabase URLs from `SUPABASE_URL`.

### Modified Capabilities

None.

## Impact

`src/lib/supabase.ts`, `test/lib/supabase.spec.ts`, `.env.example`, `docs/deployment.md`. No secret has to change.
