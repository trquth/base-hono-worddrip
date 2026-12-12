# Spec Delta

## Purpose

Send a word to Telegram on a schedule from Google Apps Script.

## ADDED Requirements

### Requirement: Scheduled words

The system SHALL provide `gas/Code.gs`, whose daily time triggers at 7, 11, 14, 17 and 21 h (Asia/Ho_Chi_Minh) call the Worker's `POST /words/send` with `Authorization: Bearer <API_KEY>`, reading `API_KEY` and the Worker URL as the requirement "Key and URL come from the push" says, and SHALL throw on any non-200 answer so Apps Script emails the owner.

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

### Requirement: Key and URL come from the push

The system SHALL take `API_KEY` and the Worker URL only from the `API_KEY` and `WORKER_URL` constants of `gas/Code.gs`, with no default value and no Script Property, and SHALL keep both constants empty in the committed file.

#### Scenario: A copy that was not pushed by the workflow

- **WHEN** `sendWord` or `checkSetup` runs from a `Code.gs` whose `API_KEY` or `WORKER_URL` constant is empty
- **THEN** it throws "API_KEY is not set: set the API_KEY repository secret and push again." or "WORKER_URL is not set: set the WORKER_URL repository variable (the Worker's https URL) and push again."

### Requirement: The push stamps the key and the URL

The "Push Apps Script" workflow SHALL write `API_KEY` and `WORKER_URL` into the pushed copy only, from the repository secret `API_KEY` (32 to 256 characters of `A-Z a-z 0-9 _ -`) and the repository variable or secret `WORKER_URL` (an https origin), SHALL fail when either is empty or malformed, and SHALL never print the key.

#### Scenario: Push with both set

- **WHEN** the workflow runs with `API_KEY` and `WORKER_URL` set
- **THEN** the pushed `Code.gs` holds both values, the log says only that the key was stamped, and the run summary shows the Worker and warns that the key is readable in the Apps Script project

#### Scenario: Either value empty

- **WHEN** the repository secret `API_KEY` or `WORKER_URL` is empty
- **THEN** the push fails with an error naming what is missing, and nothing is pushed

#### Scenario: Value malformed

- **WHEN** `WORKER_URL` is not an https origin or `API_KEY` is not 32 to 256 characters of `A-Z a-z 0-9 _ -`
- **THEN** the push fails with an error that does not contain the value

### Requirement: Triggers

The system SHALL provide `installTriggers`, which first deletes every trigger of the Apps Script project and then creates one daily `sendWord` trigger per hour of `HOURS`, and `removeTriggers`, which deletes every trigger of the project and logs the handlers of the stale ones.

#### Scenario: Install triggers

- **WHEN** the owner runs `installTriggers` with `HOURS` [7, 11, 14, 17, 21]
- **THEN** the project has exactly five `sendWord` triggers, at 7, 11, 14, 17 and 21 h Vietnam time

#### Scenario: Rerun

- **WHEN** the owner runs `installTriggers` again
- **THEN** the old triggers are deleted first, so none is duplicated

#### Scenario: Stale trigger of an old script

- **WHEN** the project still has a trigger for another function, such as `fetchAll`, and the owner runs `installTriggers` or `removeTriggers`
- **THEN** that trigger is deleted too and the log names `fetchAll` as a stale one
