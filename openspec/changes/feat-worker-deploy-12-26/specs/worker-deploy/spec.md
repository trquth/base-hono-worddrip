# Spec Delta

## Purpose

Deploy the Worker from GitHub Actions with its secrets, show where it is live, and summarise the run.

## ADDED Requirements

### Requirement: Worker secrets are uploaded with the Worker

The system SHALL deploy with `cf deploy --prebuilt --secrets-file .github/deploy.secrets.env`, where that file holds only `NAME=${NAME}` references for exactly the secret bindings of `cloudflare.config.ts` and the deploy step gets each value from the repository secret of the same name. The system SHALL NOT upload `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` into the Worker and SHALL NOT pass them to the notify job.

#### Scenario: First deploy of a Worker that does not exist yet

- **WHEN** a tag `vX.Y.Z` on main is pushed and every repository secret is set
- **THEN** `cf deploy` creates the Worker with its secrets and finishes without "required secrets have not been set"
- **AND** the Worker's secrets are exactly the bindings declared with `bindings.secret()`

#### Scenario: A repository secret is missing

- **WHEN** one of the Worker secrets, `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` is empty in GitHub
- **THEN** the "Check Cloudflare secrets" step fails before any deploy
- **AND** the error lists the missing names and no value

#### Scenario: Cloudflare credentials stay out of the Worker

- **WHEN** the deploy runs
- **THEN** the secrets file does not name `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID`
- **AND** the notify job receives only `NOTIFY_URL` and `NOTIFY_API_KEY`

### Requirement: The Worker is named worddrip

The system SHALL deploy the Worker as `worddrip`, served at `https://worddrip.<subdomain>.workers.dev`.

#### Scenario: Worker URL

- **WHEN** the deploy finishes
- **THEN** `GET /health` on `https://worddrip.<subdomain>.workers.dev` answers 200 `{ status: "ok", version }`

### Requirement: The live link is the Worker's own

The system SHALL take the live link from `cf deploy`'s output, matching only `https://worddrip.<subdomain>.workers.dev`, falling back to the repository variable `WORKER_URL` when the output has none, and SHALL expose it as the deploy job's `url` output, the `production` environment URL and the Telegram report's live link. It SHALL ignore the `BUZZ_URL` binding that `cf deploy` also prints.

#### Scenario: Buzz URL printed before the Worker URL

- **WHEN** the output contains `https://buzz.<subdomain>.workers.dev` before `https://worddrip.<subdomain>.workers.dev`
- **THEN** the link is the `worddrip` URL

#### Scenario: No URL in the output

- **WHEN** the output has no `worddrip` URL and `WORKER_URL` is set
- **THEN** the link is `WORKER_URL`

#### Scenario: No URL anywhere

- **WHEN** the output has no `worddrip` URL and `WORKER_URL` is empty
- **THEN** the link is empty, the deploy still succeeds, and a warning says no Worker URL was found

### Requirement: A successful run shows a summary

The system SHALL write, after a successful deploy, a summary headed `### Cloudflare Worker deploy` listing the package version and the tag, the Worker link, the Worker version ID (only when `cf deploy` prints it) and the short commit, followed by a hint to open `/health`, and SHALL print a notice carrying the link. The summary SHALL NOT contain any secret value.

#### Scenario: Deploy with a link

- **WHEN** the deploy succeeds and the link is known
- **THEN** the run summary shows the Version, Worker, Worker version ID and Commit bullets and "Open `<url>/health` to check it"
- **AND** a `::notice` titled `Deployed <tag>` carries the link

#### Scenario: Deploy without a link

- **WHEN** the deploy succeeds and no link is known
- **THEN** the summary is still written and says the link was not found and that `WORKER_URL` can be set
