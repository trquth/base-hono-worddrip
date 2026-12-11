# Spec Delta

## Purpose

Show the Worddrip app icon in browser tabs on the Worker.

## ADDED Requirements

### Requirement: Favicon

The system SHALL answer `GET /favicon.svg` and `GET /favicon.ico` without authentication with the app icon as `image/svg+xml` and `Cache-Control: public, max-age=86400`, and SHALL leave both out of the OpenAPI document.

#### Scenario: Icon served

- **WHEN** `GET /favicon.ico` or `GET /favicon.svg` is called with no credentials
- **THEN** it answers 200 with `Content-Type: image/svg+xml` and the icon's SVG

#### Scenario: Docs keep Swagger's icon

- **WHEN** `GET /docs` is called with `SWAGGER_ENABLED=true` and valid credentials
- **THEN** the page links Swagger UI's own `favicon-32x32.png` and `favicon-16x16.png`, not `/favicon.ico`

#### Scenario: Other paths unchanged

- **WHEN** `GET /favicon.png` is called
- **THEN** it answers 404 `NOT_FOUND`
