/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

const raw = readFileSync('.github/workflows/gas.yml', 'utf8')
const workflow = parse(raw)
const steps: any[] = workflow.jobs.push.steps
const runOf = (s: any): string => s.run ?? ''
const stepNamed = (name: string) => steps.find((s) => s.name === name)
const CLASP = '@google/clasp@3.4.1'

describe('gas workflow: triggers', () => {
  it('runs only when started (pnpm gas:push or the Actions tab), on main', () => {
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch'])
    expect(workflow.jobs.push.if).toBe("github.ref == 'refs/heads/main'")
  })

  it('is what pnpm gas:push starts', () => {
    const script = readFileSync('scripts/push-gas.sh', 'utf8')
    expect(script).toContain('WORKFLOW="gas.yml"')
    expect(script).toContain('gh workflow run "$WORKFLOW" --ref "$BRANCH"')
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts['gas:push']).toBe('bash scripts/push-gas.sh')
  })

  it('reads the repository and never runs two pushes at once', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' })
    expect(workflow.concurrency).toEqual({ group: 'gas-push', 'cancel-in-progress': false })
  })
})

describe('gas workflow: push', () => {
  it('pushes gas/ with a pinned clasp, forcing the manifest, keeping its exit code', () => {
    const push = stepNamed('Push with clasp')
    expect(push['working-directory']).toBe('gas')
    expect(runOf(push)).toContain('set -o pipefail')
    expect(runOf(push)).toContain(`npx --yes ${CLASP} push --force 2>&1 | tee`)
    expect(runOf(push).trim().endsWith('exit 1')).toBe(true)
  })

  it('explains the usual push failures', () => {
    const push = runOf(stepNamed('Push with clasp'))
    for (const text of ['insufficient authentication scopes', 'invalid_grant', 'has not enabled the Apps Script API', 'Requested entity was not found']) {
      expect(push).toContain(text)
    }
  })

  it('shows the files and the editor link before pushing, and writes a summary', () => {
    const names = steps.map((s) => s.name)
    expect(names.indexOf('Show the target project')).toBe(names.indexOf('Push with clasp') - 1)
    const show = stepNamed('Show the target project')
    expect(show.env).toEqual({
      GAS_SCRIPT_ID_VAR: '${{ vars.GAS_SCRIPT_ID }}',
      GAS_SCRIPT_ID_ALSO_SECRET: "${{ secrets.GAS_SCRIPT_ID != '' }}",
      WORKER_URL_STAMPED: '${{ steps.stamp.outputs.worker_url }}',
      API_KEY_STAMPED: '${{ steps.stamp.outputs.api_key_stamped }}'
    })
    expect(runOf(show)).toContain('- API key:')
    expect(runOf(show)).toContain('- Worker:')
    expect(runOf(show)).toContain('delete the secret GAS_SCRIPT_ID and keep the variable')
    expect(runOf(show)).toContain('${id: -6}')
    expect(runOf(show)).toContain(`npx --yes ${CLASP} status`)
    expect(runOf(show)).toContain('https://script.google.com/d/')
    expect(runOf(show)).toContain('$GITHUB_STEP_SUMMARY')
  })

  it("writes package.json's version into Code.gs before the push", () => {
    const names = steps.map((s) => s.name)
    expect(names.indexOf('Stamp the project version')).toBeLessThan(names.indexOf('Push with clasp'))
    const stamp = runOf(stepNamed('Stamp the project version'))
    expect(stamp).toContain('require("./package.json").version')
    expect(stamp).toContain('gas/Code.gs')
    expect(stamp).toContain('process.exit(1)')
    // The placeholder the step replaces is in Code.gs exactly once.
    expect(readFileSync('gas/Code.gs', 'utf8').split("var VERSION = 'dev';").length).toBe(2)
  })

  it('stamps the Worker URL from the WORKER_URL variable, only an https origin, and says when it is not set', () => {
    const stamp = stepNamed('Stamp the project version')
    expect(stamp.env).toMatchObject({ WORKER_URL: '${{ vars.WORKER_URL }}' })
    const run = runOf(stamp)
    expect(run).toContain("var WORKER_URL = \\x27\\x27;")
    expect(run).toContain('A-Za-z0-9.-')
    expect(run).toContain('must be an https origin')
    expect(run).toContain('process.exit(1)')
    expect(run).toContain('::notice::The repository variable WORKER_URL is not set')
    expect(run).toContain('worker_url=')
  })

  it('stamps API_KEY from the repository secret: a key from pnpm generate:key only, never printed', () => {
    const stamp = stepNamed('Stamp the project version')
    expect(stamp.env).toMatchObject({ API_KEY: '${{ secrets.API_KEY }}' })
    const run = runOf(stamp)
    expect(run).toContain("var API_KEY = \\x27\\x27;")
    expect(run).toContain('A-Za-z0-9_-]{32,256}')
    expect(run).toContain('::notice::The repository secret API_KEY is not set')
    // The value is never logged, put in an output or in the summary: only "stamped" and a true/false flag.
    expect(run).not.toMatch(/console\.(log|error)\([^)]*apiKey[^)]*\)\s*;?\s*process/)
    expect(run).not.toMatch(/console\.log\([^;]*[+,]\s*apiKey/)
    expect(run).toContain('(apiKey ? "true" : "false")')
    expect(run).not.toMatch(/\+\s*apiKey\s*\+\s*"\\n/)
    expect(run).toContain('api_key_stamped=')
  })

  it('checks the secret and the script id before using them', () => {
    const names = steps.map((s) => s.name)
    expect(names.indexOf('Check Apps Script secrets')).toBeLessThan(names.indexOf('Write clasp credentials and project file'))
    expect(names.indexOf('Write clasp credentials and project file')).toBeLessThan(names.indexOf('Push with clasp'))
    const check = runOf(stepNamed('Check Apps Script secrets'))
    expect(check).toContain('CLASPRC_JSON')
    expect(check).toContain('GAS_SCRIPT_ID')
    expect(check).toContain('failed=1')
    expect(check).toContain('exit "$failed"')
  })

  it('takes GAS_SCRIPT_ID from a repository variable or secret, in the check and the write step', () => {
    for (const name of ['Check Apps Script secrets', 'Write clasp credentials and project file']) {
      expect(stepNamed(name).env.GAS_SCRIPT_ID).toBe('${{ vars.GAS_SCRIPT_ID || secrets.GAS_SCRIPT_ID }}')
    }
    expect(runOf(stepNamed('Check Apps Script secrets'))).toContain("tr -d '[:space:]'")
    expect(runOf(stepNamed('Write clasp credentials and project file'))).toContain('process.env.GAS_SCRIPT_ID.trim()')
  })

  it('writes the project file from GAS_SCRIPT_ID', () => {
    const write = stepNamed('Write clasp credentials and project file')
    expect(runOf(write)).toContain('gas/.clasp.json')
    expect(runOf(write)).toContain('rootDir')
  })

  it('pushes only Code.gs and appsscript.json', () => {
    const ignore = readFileSync('gas/.claspignore', 'utf8').split('\n').filter((l) => l && !l.startsWith('#'))
    expect(ignore).toEqual(['**/**', '!Code.gs', '!appsscript.json'])
  })

  it('keeps the generated .clasp.json out of git', () => {
    expect(readFileSync('.gitignore', 'utf8').split('\n')).toContain('gas/.clasp.json')
  })
})

describe('gas workflow: credentials', () => {
  it('gives CLASPRC_JSON only to the check and the step that writes the credentials file', () => {
    const using = steps.filter((s) => JSON.stringify(s).includes('secrets.CLASPRC_JSON')).map((s) => s.name)
    expect(using).toEqual(['Check Apps Script secrets', 'Write clasp credentials and project file'])
    expect(new Set(raw.match(/secrets\.\w+/g))).toEqual(
      new Set(['secrets.CLASPRC_JSON', 'secrets.GAS_SCRIPT_ID', 'secrets.NOTIFY_API_KEY', 'secrets.API_KEY'])
    )
    // secrets.API_KEY goes only to the stamp step, which writes it into the pushed copy and never prints it.
    expect(steps.filter((s) => JSON.stringify(s).includes('secrets.API_KEY')).map((s) => s.name)).toEqual(['Stamp the project version'])
  })

  it('writes the credentials owner-only and never prints them', () => {
    const write = runOf(stepNamed('Write clasp credentials and project file'))
    expect(write).toContain('umask 077')
    expect(write).toContain('> "$HOME/.clasprc.json"')
    for (const s of steps) {
      expect(runOf(s)).not.toMatch(/echo[^\n]*\$CLASPRC_JSON/)
      expect(runOf(s)).not.toMatch(/cat[^\n]*clasprc/)
    }
    expect(raw).not.toContain('set -x')
  })

  it('removes the credentials file even when the push fails', () => {
    const cleanup = stepNamed('Remove clasp credentials')
    expect(cleanup.if).toBe('always()')
    expect(runOf(cleanup)).toContain('rm -f "$HOME/.clasprc.json"')
    expect(steps.at(-1)).toBe(cleanup)
  })

  it('uses only GitHub actions, none of them given a secret', () => {
    const uses = steps.filter((s) => s.uses).map((s) => s.uses)
    expect(uses).toEqual(['actions/checkout@v7', 'actions/setup-node@v7'])
    for (const s of steps.filter((x) => x.uses)) expect(JSON.stringify(s)).not.toContain('secrets.')
  })
})

describe('gas workflow: report', () => {
  const notify = workflow.jobs.notify

  it("passes the stamped version out of the push job", () => {
    expect(stepNamed('Stamp the project version').id).toBe('stamp')
    expect(runOf(stepNamed('Stamp the project version'))).toContain('process.env.GITHUB_OUTPUT')
    expect(workflow.jobs.push.outputs).toEqual({ version: '${{ steps.stamp.outputs.version }}' })
  })

  it("reports every run to Telegram through base-hono-buzz's notify.yml", () => {
    expect(notify.uses).toBe('trquth/base-hono-buzz/.github/workflows/notify.yml@main')
    expect(notify.needs).toEqual(['push'])
    expect(notify.if).toBe('${{ always() }}')
    expect(notify.secrets).toEqual({
      NOTIFY_URL: "${{ 'https://buzz.tranquthien.workers.dev' }}",
      NOTIFY_API_KEY: '${{ secrets.NOTIFY_API_KEY }}'
    })
  })

  it('says what was pushed, where, and which stage failed', () => {
    expect(notify.with.project).toBe('Worddrip · Apps Script')
    expect(notify.with.status).toContain("needs.push.result == 'success' && 'success'")
    expect(notify.with.status).toContain("'failure'")
    expect(notify.with.message).toContain('needs.push.outputs.version')
    expect(notify.with.failed_stage).toBe('Push gas/ to Apps Script')
    expect(notify.with.live_url).toBe("${{ vars.GAS_SCRIPT_ID && format('https://script.google.com/d/{0}/edit', vars.GAS_SCRIPT_ID) || '' }}")
  })

  it('never gives the clasp credentials to the report', () => {
    expect(JSON.stringify(notify)).not.toContain('CLASPRC_JSON')
  })
})

describe('gas/Code.gs', () => {
  const code = readFileSync('gas/Code.gs', 'utf8')

  it('sends the next word through POST /words/send with the bearer key', () => {
    expect(code).toContain("callWorker_('post', '/words/send')")
    expect(code).toContain("Authorization: 'Bearer ' + apiKey_()")
    expect(code).toContain("var HANDLER = 'sendWord';")
    expect(code).toMatch(/function sendWord\(\)/)
  })

  it('runs at 7, 11, 14, 17 and 21 h Vietnam time', () => {
    expect(code).toContain('var HOURS = [7, 11, 14, 17, 21];')
    expect(code).toContain("var TIME_ZONE = 'Asia/Ho_Chi_Minh';")
    expect(JSON.parse(readFileSync('gas/appsscript.json', 'utf8')).timeZone).toBe('Asia/Ho_Chi_Minh')
  })

  it('reads API_KEY from Script Properties, and WORKER_URL from the property first, then the stamped constant; no URL or key in the file', () => {
    expect(code).toContain("getProperty('API_KEY')")
    expect(code).toContain("getProperty('WORKER_URL') || WORKER_URL")
    // The committed constant is empty: the push stamps it, so no URL is ever committed.
    expect(code.split("var WORKER_URL = '';").length).toBe(2)
    expect(code.split("var API_KEY = '';").length).toBe(2)
    expect(code).toContain("getProperty('API_KEY') || API_KEY")
    expect(code).not.toContain('DEFAULT_WORKER_URL')
    expect(code).not.toMatch(/workers\.dev['"]/)
    // A pasted key (API_KEY, a bot token) has a long run of letters and digits; the file has none.
    expect(code).not.toMatch(/[A-Za-z0-9]{24,}/)
    expect(code).not.toMatch(/Logger\.log\([^)]*apiKey_\(\)/)
  })

  it('checks the setup without sending a word', () => {
    const check = code.slice(code.indexOf('function checkSetup'), code.indexOf('// ---- helpers'))
    expect(check).toContain('/health/supabase')
    expect(check).not.toContain('/words/send')
  })
})
