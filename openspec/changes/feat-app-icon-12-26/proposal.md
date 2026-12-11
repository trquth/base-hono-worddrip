# Proposal

## Why

Browser tabs on the Worker URL and on `/docs` show a blank icon (and `/favicon.ico` answers 404). Worddrip now has an app icon: a light-blue drop holding a "w" on a navy rounded square.

## What Changes

- Public `GET /favicon.svg` and `GET /favicon.ico` answer the icon as `image/svg+xml` with `Cache-Control: public, max-age=86400`; hidden from the OpenAPI document.
- The Swagger page (`/docs`) keeps Swagger's default icon: it links `swagger-ui-dist`'s favicons, so it does not fall back to the app's `/favicon.ico`.
- The icon is a fixed SVG in `src/common/http/icon.ts`; the "w" is a path, since a favicon cannot load web fonts.

## Capabilities

### New Capabilities

- `app-icon`: serving the app icon as the favicon.

### Modified Capabilities

None.

## Impact

`src/common/http/icon.ts`, `src/routes/icon.route.ts`, `src/app.ts`, `test/routes/icon.spec.ts`, docs (`architecture.md`, `ai-instructions.md`: the favicon joins the public routes), `README.md`.
