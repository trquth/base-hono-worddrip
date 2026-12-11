/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

const workflow = parse(readFileSync('.github/workflows/deploy.yml', 'utf8'))
const notify = workflow.jobs.notify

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
    expect(notify.with.live_url).toBe("${{ vars.WORKER_URL || '' }}")
  })

  it('the failed-stage names match the job names', () => {
    expect(workflow.jobs.verify.name).toBe('Typecheck, test and build')
    expect(workflow.jobs.deploy.name).toBe('Deploy to Cloudflare')
  })

  it('keeps the read-only permissions', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' })
  })
})
