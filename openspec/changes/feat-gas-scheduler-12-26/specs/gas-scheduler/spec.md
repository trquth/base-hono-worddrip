# Spec Delta

## Purpose

Send a word to Telegram on a schedule from Google Apps Script.

## ADDED Requirements

### Requirement: Scheduled words

The system SHALL provide `gas/Code.gs`, whose daily time triggers at 7, 11, 14, 17 and 21 h (Asia/Ho_Chi_Minh) call the Worker's `POST /words/send` with `Authorization: Bearer <API_KEY>`, reading `API_KEY` and the Worker URL as the requirement "Key and URL come from the push or Script Properties" says, and SHALL throw on any non-200 answer so Apps Script emails the owner.

#### Scenario: Trigger fires

- **WHEN** a `sendWord` trigger fires and the Worker answers 200 `{ status: "sent", word }`
- **THEN** the script logs the word and the next word card has arrived in the chat

#### Scenario: Wrong key

- **WHEN** the Worker answers 401 `UNAUTHORIZED`
- **THEN** the script logs the status, the code and a hint, never the key, and throws

#### Scenario: Setup check

- **WHEN** `checkSetup` is run
- **THEN** it calls `GET /health` and `GET /health/supabase` and logs their status, and nothing is sent to Telegram

### Requirement: Push workflow

The system SHALL push `gas/Code.gs` and `gas/appsscript.json` with clasp 3.4.1 only when `.github/workflows/gas.yml` is started on main, SHALL write `package.json`'s version into `Code.gs` first, and SHALL write the `CLASPRC_JSON` credentials owner-only, never print them, and remove them even when the push fails.

#### Scenario: Push started

- **WHEN** `pnpm gas:push` runs the workflow on main with `CLASPRC_JSON` and `GAS_SCRIPT_ID` set
- **THEN** only `Code.gs` and `appsscript.json` are pushed, `var VERSION` holds the package version, and the result is reported to Telegram through buzz's `notify.yml`

#### Scenario: Missing secret

- **WHEN** `CLASPRC_JSON` or `GAS_SCRIPT_ID` is missing
- **THEN** the run stops before writing any file, naming the missing one

### Requirement: Key and URL come from the push or Script Properties

The system SHALL read `API_KEY` and the Worker URL from the Script Property of the same name, else from the `API_KEY` and `WORKER_URL` constants of `gas/Code.gs`. The committed file SHALL keep both constants empty; the "Push Apps Script" workflow SHALL write them into the pushed copy only, from the repository secret `API_KEY` (32 to 256 characters of `A-Z a-z 0-9 _ -`) and the repository variable `WORKER_URL` (an https origin), and SHALL never print the key.

#### Scenario: Push with the secret and the variable set

- **WHEN** the workflow runs with `API_KEY` and `WORKER_URL` set
- **THEN** the pushed `Code.gs` holds both values, the log says only that the key was stamped, and the run summary warns that the key is readable in the Apps Script project

#### Scenario: Secret malformed

- **WHEN** the repository secret `API_KEY` is not 32 to 256 characters of `A-Z a-z 0-9 _ -`
- **THEN** the push stops with an error that does not contain the value

#### Scenario: Secret or variable not set

- **WHEN** the repository secret `API_KEY` or the variable `WORKER_URL` is empty
- **THEN** the file keeps that constant empty, a notice says the Script Property is required, and `sendWord` throws "API_KEY is not set" or "WORKER_URL is not set" unless the Script Property exists
