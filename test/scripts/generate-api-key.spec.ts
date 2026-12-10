import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { describe, expect, it } from 'vitest'

const run = async () => (await promisify(execFile)('node', ['scripts/generate-api-key.mjs'])).stdout

describe('scripts/generate-api-key.mjs', () => {
  it('prints one 43-character base64url key (32 random bytes) and nothing else', async () => {
    const out = await run()
    expect(out).toMatch(/^[A-Za-z0-9_-]{43}\n$/)
    expect(Buffer.from(out.trim(), 'base64url')).toHaveLength(32)
  })

  it('prints a different key every time', async () => {
    const keys = await Promise.all([run(), run(), run()])
    expect(new Set(keys).size).toBe(3)
  })

  it('makes a key the server accepts (32 or more characters)', async () => {
    expect((await run()).trim().length).toBeGreaterThanOrEqual(32)
  })
})
