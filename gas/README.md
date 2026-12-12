# Google Apps Script scheduler

Sends a word to Telegram several times a day by calling the Worker's `POST /words/send`. Each call sends the next word of the selected lesson to the bot's chat, exactly as the **Next Word** button does: picture, AI example, buttons, and the progress is saved. When the lesson is finished it moves on to the next lesson and sends its first word; after the last word of the last lesson every lesson is reset and it starts again from lesson 1; with no lesson selected it starts with the first lesson (the pick-a-lesson message is sent only if there are no lessons).

| File | What |
|---|---|
| `Code.gs` | `sendWord` (called by the triggers), `installTriggers`, `removeTriggers`, `checkSetup` |
| `appsscript.json` | Manifest: time zone `Asia/Ho_Chi_Minh`, V8, scopes for `UrlFetchApp` and triggers |

## Schedule

`HOURS = [7, 11, 14, 17, 21]` in `Code.gs`: one daily trigger per hour, Vietnam time, so five words a day. Apps Script runs an hourly trigger at some minute within that hour (not exactly on the hour). To change the hours, edit `HOURS` and run `installTriggers` again (it replaces the old triggers). Each word also asks Gemini for an example, so more hours use more of Gemini's free daily limit.

## Setup

1. Go to [script.google.com](https://script.google.com) → **New project**, name it e.g. "Worddrip scheduler".
2. Replace `Code.gs` with this folder's `Code.gs`. In **Project Settings**, tick **Show "appsscript.json" manifest file in editor**, then replace it with this folder's `appsscript.json`.
3. **Project Settings → Script Properties**:

   | Property | Value |
   |---|---|
   | `API_KEY` | optional when pushing from GitHub: the push writes the repository secret `API_KEY` into `Code.gs`. Set it here (the Worker's `API_KEY`, the same value as `.env` and the Worker secret) when you pasted the code by hand or have no such secret; a Script Property overrides the stamped value |
   | `WORKER_URL` | optional when pushing from GitHub: the push writes the repository variable `WORKER_URL` into `Code.gs`. Set it here (the deployed Worker's https URL, e.g. `https://worddrip.<subdomain>.workers.dev`) when you pasted the code by hand or have no variable; a Script Property overrides the stamped value |

4. In the editor, run **`checkSetup`** and authorize when asked. The log should show `GET /health → 200` and `GET /health/supabase → 200 (API_KEY accepted, Supabase connected)`; nothing is sent to Telegram.
5. Pick a lesson in Telegram (`/all_lessons`), then run **`sendWord`** once: one word card arrives in the chat.
6. Run **`installTriggers`**: **Triggers** (clock icon) lists five `sendWord` triggers.

With [clasp](https://github.com/google/clasp) instead: `cd gas && npx @google/clasp@3.4.1 create --type standalone --title "Worddrip scheduler" && npx @google/clasp@3.4.1 push`, then steps 3 to 6. `clasp create` writes `.clasp.json` (the script id, gitignored); it holds no secret. After that, GitHub Actions can push for you (below).

## Push from GitHub Actions

`.github/workflows/gas.yml` ("Push Apps Script") pushes `Code.gs` and `appsscript.json` to the Apps Script project. It runs only when you start it, on `main`:

```bash
pnpm gas:push           # gh workflow run gas.yml --ref main
pnpm gas:push --watch   # and follow the run
pnpm manage gas         # same, from the menu
```

or Actions → Push Apps Script → Run workflow. It pushes what is on `origin/main`, so commit and push your `gas/` changes first (the script warns when they differ). `pnpm gas:push` needs the GitHub CLI: `brew install gh`, then `gh auth login`. Before the push the workflow writes `package.json`'s version into `Code.gs` (`var VERSION = 'dev';` in the repository becomes e.g. `'0.1.1'`); `sendWord` logs it with each run and `checkSetup` shows it next to the Worker's version. Installed triggers keep running and use the new code. One-time setup:

1. Create the Apps Script project (Setup, steps 1 to 3 above) and copy its **Script ID** (Project Settings → IDs).
2. On your machine: `npx @google/clasp@3.4.1 login`. It opens Google sign-in and writes `~/.clasprc.json`. Also enable the Apps Script API for your account at [script.google.com/home/usersettings](https://script.google.com/home/usersettings), or clasp cannot push.
3. In GitHub → Settings → Secrets and variables → Actions:

   | Kind | Name | Value |
   |---|---|---|
   | Secret | `CLASPRC_JSON` | the whole contents of `~/.clasprc.json` (it holds a Google refresh token: never share or print it) |
   | Variable (or secret) | `GAS_SCRIPT_ID` | the Script ID, at the repository level: not under Settings → Environments |
   | Secret | `API_KEY` | the Worker's `API_KEY` (already there for the Worker deploy); the push writes it into the pushed `Code.gs`, never into the repository. **Anyone who can open the Apps Script project can then read it**, and it stays in the project's saved versions: keep the project private |
   | Variable | `WORKER_URL` | the Worker's https origin, e.g. `https://worddrip.tranquthien.workers.dev` (no path); the push writes it into `Code.gs`, so no Script Property is needed. Not a secret |

4. Run `pnpm gas:push` once, then run `installTriggers` in the editor if not done yet.

The workflow writes the credentials owner-only, never prints them and removes them at the end; `gas/.clasp.json` is generated from `GAS_SCRIPT_ID` (gitignored) and `gas/.claspignore` keeps this README out of the push. If the run stops with "Missing: GAS_SCRIPT_ID", the ID is under an Environment or has another name: add it on the repository's Actions page, named exactly `GAS_SCRIPT_ID`. If the push fails with an authentication error, the refresh token expired or was revoked: run `clasp login` again and update `CLASPRC_JSON`.

## Using the old project (base_gas_typescript)

A push replaces **every** file of the target project with `Code.gs` and `appsscript.json`. To turn the old Apps Script bot into the scheduler:

1. **Back it up**: Overview (ⓘ) → **Make a copy**.
2. Set the repository **variable** `GAS_SCRIPT_ID` to its Script ID (Project Settings → IDs), and delete any **secret** `GAS_SCRIPT_ID`: a secret with the same value makes GitHub mask the id (`***`) in the run.
3. `pnpm gas:push --watch`, then reload the editor: only `Code.gs` and `appsscript.json` remain.
4. **Triggers**: delete the old ones (their functions no longer exist), then set `API_KEY` and `WORKER_URL` in Script Properties only if the repository secret and variable are not set, run `checkSetup` and `installTriggers`.
5. The old web app (`doPost`) is gone: point Telegram at the Worker (`POST /telegram/webhook/set`, see [docs/deployment.md](../docs/deployment.md)). The old code held the bot token and the Supabase key in plain text and the project history keeps them: revoke that bot token with @BotFather if you have not.

## Telegram report

After every push, the workflow's last job ("Report the result") sends the outcome to Telegram through base-hono-buzz's `notify.yml`: "Worddrip · Apps Script", the pushed version and the editor link on success, the failed stage on failure. It uses the repository secret `NOTIFY_API_KEY` (buzz's key); without it the report is skipped quietly and the push still succeeds.

## Where did my push go?

1. Open the run (Actions → Push Apps Script). Its summary shows the version, the files and the project link; in the log, "Push with clasp" should list `Code.gs` and `appsscript.json` as pushed.
2. Open that link, or in your project check **Project Settings → IDs → Script ID** equals `GAS_SCRIPT_ID`. The link is shown only when `GAS_SCRIPT_ID` is a repository variable, with the Script ID's last 6 characters to compare. If it reads `***`, the same value is also saved as a secret: delete the secret and keep the variable.
3. **Reload the editor page**: it does not refresh by itself. `Code.gs` should start its settings with `var VERSION = '<version>';`.
4. The workflow pushes `origin/main`: commit and push your `gas/` changes before `pnpm gas:push`.

`clasp push --force` replaces **every** file of the target project. If `GAS_SCRIPT_ID` pointed at another project, its files were replaced: restore them from that project's version history (File → Project history) and fix `GAS_SCRIPT_ID`.

## Failures

`sendWord` logs the status and error code, never the key, then throws so Apps Script emails you the failure (Triggers → notifications):

| Status | Meaning |
|---|---|
| 401 `UNAUTHORIZED` | `API_KEY` differs from the Worker's: update the Script Property |
| 404 `NOT_FOUND` | `WORKER_URL` is wrong, or the Worker is older than `POST /words/send`: deploy it |
| 503 `NOT_CONFIGURED` | the Worker has no `NOTIFY_API_KEY`, so it cannot send through buzz |
| 502 `SUPABASE_ERROR` | the Worker could not read the vocabulary: run `checkSetup`, which shows the reason and a hint |
| 502 `TELEGRAM_ERROR` | buzz or Telegram failed; the next run retries |

When `API_KEY` is rotated (`pnpm generate:key`), update the Worker secret and the GitHub secret `API_KEY`, deploy, then run `pnpm gas:push` again (or update the Script Property if you use one). Old saved versions of the Apps Script project still contain the old key, which no longer works. To stop the words, run `removeTriggers`.
