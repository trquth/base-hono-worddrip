/// <reference types="node" />
import { spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

// Runs scripts/set-webhook.sh in a throwaway folder with its own .env. None of these cases reaches the network.
const root = mkdtempSync(join(tmpdir(), 'set-webhook-spec-'))
let n = 0
afterAll(() => rmSync(root, { recursive: true, force: true }))

function fixture(env = '') {
  const dir = join(root, String(n++))
  mkdirSync(join(dir, 'scripts'), { recursive: true })
  cpSync(resolve('scripts/set-webhook.sh'), join(dir, 'scripts/set-webhook.sh'))
  cpSync(resolve('scripts/lib'), join(dir, 'scripts/lib'), { recursive: true })
  if (env) writeFileSync(join(dir, '.env'), env)
  return dir
}

const webhook = (dir: string, args: string[] = []) =>
  new Promise<{ code: number; out: string }>((done) => {
    const env = { ...process.env }
    delete env.API_KEY
    delete env.WORKER_URL
    const child = spawn('bash', ['scripts/set-webhook.sh', ...args], { cwd: dir, env })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    child.on('close', (code) => done({ code: code ?? -1, out }))
    child.stdin.end()
  })

describe('set-webhook.sh', () => {
  it('--help prints the usage and exits 0', async () => {
    const r = await webhook(fixture(), ['--help'])
    expect(r.code).toBe(0)
    expect(r.out).toContain('Usage: pnpm webhook')
    expect(r.out).toContain('https://worddrip.tranquthien.workers.dev')
  })

  it('an unknown option exits 2', async () => {
    const r = await webhook(fixture('API_KEY=k\n'), ['--nope'])
    expect(r.code).toBe(2)
    expect(r.out).toContain("unknown option '--nope'")
  })

  it('a Worker URL that is not http(s) exits 2', async () => {
    const r = await webhook(fixture('API_KEY=k\n'), ['worker.example.dev'])
    expect(r.code).toBe(2)
    expect(r.out).toContain('must start with https://')
  })

  it('a --webhook-url that is not https exits 2', async () => {
    const r = await webhook(fixture('API_KEY=k\n'), ['--webhook-url', 'http://x.dev/telegram/webhook'])
    expect(r.code).toBe(2)
    expect(r.out).toContain('must be https')
  })

  it('without API_KEY it exits 2 and says where to put it', async () => {
    const r = await webhook(fixture())
    expect(r.code).toBe(2)
    expect(r.out).toContain('API_KEY is not set')
  })

  it('never prints the key', async () => {
    const secret = 'super-secret-key-1234567890'
    const r = await webhook(fixture(`API_KEY=${secret}\n`), ['--webhook-url', 'http://x.dev'])
    expect(r.out).not.toContain(secret)
  })
})
