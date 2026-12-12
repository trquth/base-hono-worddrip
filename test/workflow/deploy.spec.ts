/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

const workflow = parse(readFileSync('.github/workflows/deploy.yml', 'utf8'))
const notify = workflow.jobs.notify
const deployJob = workflow.jobs.deploy
const secretsFile = readFileSync('.github/deploy.secrets.env', 'utf8')
  .split('\n')
  .filter((line) => line.trim() !== '' && !line.startsWith('#'))

describe('deploy workflow: Telegram report', () => {
  it("reports through base-hono-buzz's notify.yml after verify and deploy, on every outcome", () => {
    expect(notify.uses).toBe('trquth/base-hono-buzz/.github/workflows/notify.yml@main')
    expect(notify.needs).toEqual(['verify', 'deploy'])
    expect(notify.if).toBe("${{ always() && needs.verify.result != 'skipped' }}")
  })

  it('gets only the buzz URL and key, never the Cloudflare secrets', () => {
    expect(notify.secrets).toEqual({
      NOTIFY_URL: "${{ 'https://buzz.tranquthien.workers.dev' }}",
      NOTIFY_API_KEY: '${{ secrets.NOTIFY_API_KEY }}'
    })
    expect(JSON.stringify(notify)).not.toMatch(/CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID/)
  })

  it('says what was deployed, where, and which stage failed', () => {
    expect(notify.with.project).toBe('Worddrip · Worker')
    expect(notify.with.status).toBe(
      "${{ needs.deploy.result == 'success' && 'success' || ((needs.verify.result == 'failure' || needs.deploy.result == 'failure') && 'failure' || 'cancelled') }}"
    )
    expect(notify.with.message).toBe("${{ needs.deploy.result == 'success' && format('Deployed {0}', github.ref_name) || '' }}")
    expect(notify.with.failed_stage).toContain("needs.verify.result == 'failure' && 'Typecheck, test and build'")
    expect(notify.with.failed_stage).toContain("needs.deploy.result == 'failure' && 'Deploy to Cloudflare'")
    expect(notify.with.live_url).toBe("${{ needs.deploy.outputs.url || vars.WORKER_URL || '' }}")
  })

  it('the failed-stage names match the job names', () => {
    expect(workflow.jobs.verify.name).toBe('Typecheck, test and build')
    expect(workflow.jobs.deploy.name).toBe('Deploy to Cloudflare')
  })

  it('keeps the read-only permissions', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' })
  })
})

describe('deploy workflow: the Worker secrets', () => {
  const step = deployJob.steps.find((s: { name?: string }) => s.name === 'Deploy to Cloudflare')
  const names = secretsFile.map((line) => line.split('=')[0])

  it('uploads them with the Worker, since a Worker that does not exist yet cannot have secrets set in advance', () => {
    expect(step.run).toContain('pnpm exec cf deploy --prebuilt --secrets-file .github/deploy.secrets.env')
  })

  it('the secrets file holds references only, one per secret binding of cloudflare.config.ts', () => {
    const config = readFileSync('cloudflare.config.ts', 'utf8')
    const bound = [...config.matchAll(/^\s+([A-Z_]+): bindings\.secret\(\)/gm)].map((m) => m[1])
    expect([...names].sort()).toEqual([...bound].sort())
    for (const line of secretsFile) expect(line).toMatch(/^([A-Z_]+)=\$\{\1\}$/)
  })

  it('the deploy step gets each one from the repository secret of the same name', () => {
    for (const name of names) expect(step.env[name]).toBe(`\${{ secrets.${name} }}`)
  })

  it('the check step requires them before anything is deployed', () => {
    const check = deployJob.steps.find((s: { name?: string }) => s.name === 'Check Cloudflare secrets')
    for (const name of names) expect(check.env[name]).toBe(`\${{ secrets.${name} }}`)
    expect(check.run).toContain(names.join(' '))
  })
})

describe('deploy workflow: the live link', () => {
  const steps: { name?: string; id?: string; run?: string; if?: string }[] = deployJob.steps

  it('takes the URL from the output of cf deploy and exposes it, falling back to WORKER_URL', () => {
    const step = steps.find((s) => s.id === 'deploy')!
    expect(step.run).toContain('set -o pipefail')
    expect(step.run).toContain('--secrets-file .github/deploy.secrets.env')
    const workerName = /name: '([^']+)'/.exec(readFileSync('cloudflare.config.ts', 'utf8'))![1]
    expect(step.run).toContain(`https://${workerName}\\.[A-Za-z0-9.-]+\\.workers\\.dev`)
    expect(step.run).toContain('url=${url:-$WORKER_URL}')
    expect(deployJob.outputs.url).toBe('${{ steps.deploy.outputs.url }}')
    expect(deployJob.environment.url).toBe('${{ steps.deploy.outputs.url || vars.WORKER_URL }}')
  })

  it('shows the link in the log and the run summary after a successful deploy', () => {
    const show = steps.find((s) => s.name === 'Show the link')!
    expect(show.if).toBe('${{ success() }}')
    expect(show.run).toContain('GITHUB_STEP_SUMMARY')
    expect(show.run).toContain('::notice')
  })

  it('writes the summary like the Apps Script push: heading, version, link, version ID, commit and a health hint', () => {
    const show = steps.find((s) => s.name === 'Show the link')!
    expect(show.run).toContain('### Cloudflare Worker deploy')
    for (const bullet of ['- Version:', '- Worker:', '- Worker version ID:', '- Commit:']) expect(show.run).toContain(bullet)
    expect(show.run).toContain('/health')
    expect(deployJob.outputs.version_id).toBe('${{ steps.deploy.outputs.version_id }}')
    expect(steps.find((s) => s.id === 'deploy')!.run).toContain('Current Version ID')
  })
})

describe('deploy workflow: the link is the Worker own link', () => {
  it('skips the BUZZ_URL binding that cf deploy prints and takes the Worker URL', () => {
    const run: string = deployJob.steps.find((s: { id?: string }) => s.id === 'deploy').run
    const pattern = /grep -oE '([^']+)'/.exec(run)![1]!
    const log = [
      'env.BUZZ_URL ("https://buzz.tranquthien.workers.dev")  Environment Variable',
      'Uploaded worddrip (7 sec)',
      '  https://worddrip.tranquthien.workers.dev'
    ].join('\n')
    const found = log.match(new RegExp(pattern))
    expect(found?.[0]).toBe('https://worddrip.tranquthien.workers.dev')
  })
})
