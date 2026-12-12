/// <reference types="node" />
import { spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

// Runs scripts/manage.sh in a throwaway folder so .env, git and package.json are test fixtures.
const SRC = resolve('scripts')
const root = mkdtempSync(join(tmpdir(), 'manage-spec-'))
let n = 0
afterAll(() => rmSync(root, { recursive: true, force: true }))

const fixture = (env?: string) => {
  const dir = join(root, `case-${++n}`)
  mkdirSync(join(dir, 'scripts/lib'), { recursive: true })
  cpSync(join(SRC, 'manage.sh'), join(dir, 'scripts/manage.sh'))
  cpSync(join(SRC, 'lib/ui.sh'), join(dir, 'scripts/lib/ui.sh'))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '0.1.0' }))
  if (env !== undefined) writeFileSync(join(dir, '.env'), env)
  return dir
}

const ENV_KEYS = [
  'API_KEY',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHAT_ID',
  'TELEGRAM_WEBHOOK_SECRET',
  'NOTIFY_API_KEY',
  'SUPABASE_URL',
  'SUPABASE_API_KEY',
  'GEMINI_API_KEY',
  'SWAGGER_ENABLED',
  'SWAGGER_USER',
  'SWAGGER_PASSWORD',
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_ACCOUNT_ID',
  'GAS_SCRIPT_ID',
  'CLASPRC_JSON',
  'WORKER_URL'
]

const manage = (dir: string, args: string[], stdin = '') =>
  new Promise<{ code: number; out: string }>((done) => {
    // Keys set in the developer's own shell must not leak into the "missing" assertions.
    const env = { ...process.env }
    for (const k of ENV_KEYS) delete env[k]
    const child = spawn('bash', ['scripts/manage.sh', ...args], { cwd: dir, env })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    child.on('close', (code) => done({ code: code ?? -1, out }))
    child.stdin.end(stdin)
  })

const ACTIONS = [
  'dev', 'docs', 'health', 'env', 'key', 'check', 'typecheck', 'test', 'build', 'install', 'release-dry', 'release', 'webhook', 'gas'
]

describe('manage.sh: actions', () => {
  it('help lists every action and exits 0', async () => {
    const r = await manage(fixture(), ['help'])
    expect(r.code).toBe(0)
    expect(r.out).toContain('Usage: pnpm manage')
    for (const a of ACTIONS) expect(r.out).toMatch(new RegExp(`^\\s+${a}\\s`, 'm'))
  })

  it('an unknown action lists the actions and exits 2', async () => {
    const r = await manage(fixture(), ['nope'])
    expect(r.code).toBe(2)
    expect(r.out).toContain("unknown action 'nope'")
    expect(r.out).toContain('release-dry')
  })

  it('env says which variables are set or missing and never prints a value', async () => {
    const secret = 'super-secret-value-1234567890'
    const r = await manage(fixture(`API_KEY=${secret}\nTELEGRAM_BOT_TOKEN=\nSUPABASE_URL=https://x.supabase.co/${secret}\n`), ['env'])
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/✅ API_KEY\s+set/)
    expect(r.out).toMatch(/✅ SUPABASE_URL\s+set/)
    expect(r.out).toMatch(/🔸 TELEGRAM_BOT_TOKEN\s+missing/)
    expect(r.out).toMatch(/🔸 SUPABASE_API_KEY\s+missing/)
    expect(r.out).toMatch(/🔸 NOTIFY_API_KEY\s+missing/)
    expect(r.out).toContain('(14 not set)')
    expect(r.out).not.toContain(secret)
    expect(r.out).not.toContain('hooks.slack.com')
  })

  it('env tells you when there is no .env file', async () => {
    const r = await manage(fixture(), ['env'])
    expect(r.out).toContain('No .env file')
    expect(r.out).toContain('(16 not set)')
  })

  it('env reads a variable from the shell too', async () => {
    const dir = fixture()
    const r = await new Promise<string>((done) => {
      const child = spawn('bash', ['scripts/manage.sh', 'env'], { cwd: dir, env: { ...process.env, API_KEY: 'from-shell-value' } })
      let out = ''
      child.stdout.on('data', (d) => (out += d))
      child.on('close', () => done(out))
    })
    expect(r).toMatch(/✅ API_KEY\s+set/)
    expect(r).not.toContain('from-shell-value')
  })
})

describe('manage.sh: menu', () => {
  it('shows the sections and quits on q', async () => {
    const r = await manage(fixture(), [], 'q\n')
    expect(r.code).toBe(0)
    expect(r.out).toContain('Base Hono Worddrip · project menu')
    for (const section of ['Develop', 'Quality', 'Release']) expect(r.out).toContain(section)
    for (const a of ACTIONS) expect(r.out).toContain(a)
  })

  it('quits when input ends', async () => {
    expect((await manage(fixture(), [], '')).code).toBe(0)
  })

  it('runs an action by number (4 = env), then returns to the menu', async () => {
    const r = await manage(fixture('API_KEY=abc\n'), [], '4\n\nq\n')
    expect(r.code).toBe(0)
    expect(r.out).toContain('Environment status')
    expect(r.out).toMatch(/✅ API_KEY\s+set/)
    expect(r.out.match(/project menu/g)).toHaveLength(2)
  })

  it('runs an action by name and warns about an unknown choice', async () => {
    const r = await manage(fixture(''), [], 'env\n\nbogus\nq\n')
    expect(r.out).toContain('Environment status')
    expect(r.out).toContain("No option 'bogus'")
  })
})
