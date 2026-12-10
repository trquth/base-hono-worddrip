/// <reference types="node" />
import { execFile } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

// Runs scripts/release.sh against a throwaway clone with a throwaway bare "origin": nothing real is touched.
const SRC = resolve('scripts')
const root = mkdtempSync(join(tmpdir(), 'release-spec-'))
let n = 0
afterAll(() => rmSync(root, { recursive: true, force: true }))

const GIT_ENV = {
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.com',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null'
}

type Result = { code: number; out: string }
const sh = (cmd: string, args: string[], cwd: string, env: Record<string, string> = {}) =>
  new Promise<Result>((done) => {
    const child = execFile(cmd, args, { cwd, env: { ...process.env, ...GIT_ENV, ...env } }, (err, stdout, stderr) =>
      done({ code: err ? ((err as any).code as number) : 0, out: `${stdout}${stderr}` })
    )
    child.stdin?.end() // no terminal: the script must not wait for input
  })
const git = async (cwd: string, ...args: string[]) => (await sh('git', args, cwd)).out.trim()

type Fixture = { work: string; origin: string; other: string }
let fx: Fixture

const writePkg = (dir: string, version: string) =>
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version, scripts: {} }, null, 2) + '\n')

async function makeFixture(): Promise<Fixture> {
  const base = join(root, `case-${++n}`)
  const origin = join(base, 'origin.git')
  const work = join(base, 'work')
  const other = join(base, 'other')
  mkdirSync(base)
  await git(base, 'init', '--bare', '-b', 'main', origin)
  await git(base, 'clone', '-q', origin, work)
  await git(work, 'checkout', '-q', '-b', 'main')
  mkdirSync(join(work, 'scripts/lib'), { recursive: true })
  cpSync(join(SRC, 'release.sh'), join(work, 'scripts/release.sh'))
  cpSync(join(SRC, 'lib/ui.sh'), join(work, 'scripts/lib/ui.sh'))
  writePkg(work, '0.1.0')
  await git(work, 'add', '-A')
  await git(work, 'commit', '-q', '-m', 'init')
  await git(work, 'push', '-q', 'origin', 'main')
  return { work, origin, other }
}

const release = (args: string[], env: Record<string, string> = {}) =>
  sh('bash', ['scripts/release.sh', ...args], fx.work, { RELEASE_REMOTE: 'origin', ...env })
const remoteTags = () => git(fx.origin, 'tag', '-l')
const remoteHead = () => git(fx.origin, 'rev-parse', 'main')
const localHead = () => git(fx.work, 'rev-parse', 'HEAD')
const pkgVersion = () => JSON.parse(readFileSync(join(fx.work, 'package.json'), 'utf8')).version
const commitFile = async (dir: string, name: string) => {
  writeFileSync(join(dir, name), name)
  await git(dir, 'add', name)
  await git(dir, 'commit', '-q', '-m', `add ${name}`)
}

beforeEach(async () => {
  fx = await makeFixture()
})

describe('release.sh: a release', () => {
  it('patch bumps package.json, commits, tags and pushes main and the tag together', async () => {
    const r = await release(['patch', '--skip-checks', '--yes'])
    expect(r.code).toBe(0)
    expect(pkgVersion()).toBe('0.1.1')
    expect(await git(fx.work, 'log', '-1', '--format=%s')).toBe('chore(release): v0.1.1')
    expect(await remoteTags()).toBe('v0.1.1')
    expect(await remoteHead()).toBe(await localHead())
    expect(await git(fx.origin, 'rev-parse', 'v0.1.1')).toBe(await localHead())
    expect(r.out).toContain('Deploy to Cloudflare')
  })

  it('minor, major and an explicit version (with or without v)', async () => {
    expect((await release(['minor', '--skip-checks', '--yes'])).code).toBe(0)
    expect(pkgVersion()).toBe('0.2.0')
    expect((await release(['v1.2.0', '--skip-checks', '--yes'])).code).toBe(0)
    expect(pkgVersion()).toBe('1.2.0')
    expect((await release(['major', '--skip-checks', '--yes'])).code).toBe(0)
    expect(pkgVersion()).toBe('2.0.0')
    expect((await remoteTags()).split('\n')).toEqual(['v0.2.0', 'v1.2.0', 'v2.0.0'])
  })

  it('with no argument: patch after a release, current when package.json is ahead', async () => {
    expect((await release(['1.0.0', '--skip-checks', '--yes'])).code).toBe(0)
    expect((await release(['--skip-checks', '--yes'])).code).toBe(0)
    expect(pkgVersion()).toBe('1.0.1')
    writePkg(fx.work, '1.5.0') // edited by hand
    expect((await release(['--skip-checks', '--yes'])).code).toBe(0)
    expect(await remoteTags()).toContain('v1.5.0')
    expect(await git(fx.work, 'log', '-1', '--format=%s')).toBe('chore(release): v1.5.0')
    expect(await git(fx.work, 'status', '--porcelain')).toBe('')
  })

  it('patch counts from the higher of package.json and the last tag', async () => {
    await git(fx.work, 'tag', 'v3.0.0')
    await git(fx.work, 'push', '-q', 'origin', 'v3.0.0')
    expect((await release(['patch', '--skip-checks', '--yes'])).code).toBe(0)
    expect(pkgVersion()).toBe('3.0.1')
  })

  it('--no-bump tags HEAD and leaves package.json alone', async () => {
    const head = await localHead()
    expect((await release(['0.1.0', '--no-bump', '--skip-checks', '--yes'])).code).toBe(0)
    expect(await localHead()).toBe(head)
    expect(await git(fx.origin, 'rev-parse', 'v0.1.0')).toBe(head)
  })

  it('pushes unpushed commits together with the release', async () => {
    await commitFile(fx.work, 'extra.txt')
    const r = await release(['patch', '--skip-checks', '--yes'])
    expect(r.code).toBe(0)
    expect(r.out).toContain('ahead')
    expect(await remoteHead()).toBe(await localHead())
    expect(await git(fx.origin, 'log', '--format=%s', '-3')).toContain('add extra.txt')
  })
})

describe('release.sh: dry run', () => {
  it('changes nothing: no commit, no tag, nothing pushed, package.json untouched', async () => {
    const head = await localHead()
    const remote = await remoteHead()
    const r = await release(['minor', '--dry-run', '--skip-checks'])
    expect(r.code).toBe(0)
    expect(r.out).toContain('Would run: git tag v0.2.0')
    expect(await localHead()).toBe(head)
    expect(await remoteHead()).toBe(remote)
    expect(await git(fx.work, 'tag', '-l')).toBe('')
    expect(await remoteTags()).toBe('')
    expect(pkgVersion()).toBe('0.1.0')
  })

  it('does not need a terminal or --yes', async () => {
    expect((await release(['patch', '--dry-run', '--skip-checks'])).code).toBe(0)
  })

  it('only warns about a dirty tree', async () => {
    writeFileSync(join(fx.work, 'dirty.txt'), 'x')
    const r = await release(['patch', '--dry-run', '--skip-checks'])
    expect(r.code).toBe(0)
    expect(r.out).toContain('Uncommitted changes')
  })
})

describe('release.sh: refusals (nothing is changed)', () => {
  const untouched = async (head: string) => {
    expect(await localHead()).toBe(head)
    expect(await remoteTags()).toBe('')
    expect(await git(fx.work, 'tag', '-l')).toBe('')
  }

  it('off main', async () => {
    await git(fx.work, 'checkout', '-q', '-b', 'topic')
    const head = await localHead()
    const r = await release(['patch', '--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(r.out).toContain('releases are cut from main')
    await untouched(head)
  })

  it('with uncommitted changes', async () => {
    writeFileSync(join(fx.work, 'dirty.txt'), 'x')
    const head = await localHead()
    const r = await release(['patch', '--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(r.out).toContain('uncommitted changes')
    await untouched(head)
  })

  it('behind origin', async () => {
    await git(root, 'clone', '-q', fx.origin, fx.other)
    await commitFile(fx.other, 'remote.txt')
    await git(fx.other, 'push', '-q', 'origin', 'HEAD:main')
    const head = await localHead()
    const r = await release(['patch', '--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(r.out).toContain('behind')
    await untouched(head)
  })

  it('diverged from origin', async () => {
    await git(root, 'clone', '-q', fx.origin, fx.other)
    await commitFile(fx.other, 'remote.txt')
    await git(fx.other, 'push', '-q', 'origin', 'HEAD:main')
    await commitFile(fx.work, 'local.txt')
    const head = await localHead()
    const r = await release(['patch', '--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(r.out).toContain('diverged')
    await untouched(head)
  })

  it('a tag that already exists locally or on origin', async () => {
    await git(fx.work, 'tag', 'v0.1.1')
    let r = await release(['0.1.1', '--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(r.out).toContain('already exists')
    await git(fx.work, 'tag', '-d', 'v0.1.1')
    await git(fx.origin, 'tag', 'v0.1.1', 'main')
    r = await release(['0.1.1', '--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(r.out).toContain('already exists')
  })

  it('a version not above the last release', async () => {
    await git(fx.work, 'tag', 'v2.0.0')
    await git(fx.work, 'push', '-q', 'origin', 'v2.0.0')
    const r = await release(['1.0.0', '--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(r.out).toContain('not above the last release')
  })

  it('a version below package.json', async () => {
    writePkg(fx.work, '5.0.0')
    await git(fx.work, 'commit', '-q', '-am', 'bump')
    await git(fx.work, 'push', '-q', 'origin', 'main')
    const r = await release(['4.0.0', '--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(r.out).toContain('below package.json')
  })

  it('a malformed version, an unknown option and too many arguments (exit 2)', async () => {
    for (const args of [['1.2'], ['v1.2.3-rc1'], ['--bogus'], ['1.0.0', '2.0.0']]) {
      const r = await release([...args, '--skip-checks', '--yes'])
      expect(r.code, args.join(' ')).toBe(2)
    }
    expect(await remoteTags()).toBe('')
  })

  it('without a terminal and without --yes', async () => {
    const head = await localHead()
    const r = await release(['patch', '--skip-checks'])
    expect(r.code).toBe(2)
    expect(r.out).toContain('without a terminal')
    await untouched(head)
  })

  it('--no-bump with an edited version, which it would leave uncommitted', async () => {
    writePkg(fx.work, '0.2.0')
    const r = await release(['0.2.0', '--no-bump', '--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(r.out).toContain('--no-bump')
  })
})

describe('release.sh: when the push is rejected', () => {
  const rejectPushes = () => {
    const hook = join(fx.origin, 'hooks/pre-receive')
    writeFileSync(hook, '#!/bin/sh\necho rejected by test >&2\nexit 1\n')
    chmodSync(hook, 0o755)
  }

  it('removes the local tag and the release commit', async () => {
    rejectPushes()
    const head = await localHead()
    const r = await release(['patch', '--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(r.out).toContain('push failed')
    expect(await localHead()).toBe(head)
    expect(await git(fx.work, 'tag', '-l')).toBe('')
    expect(pkgVersion()).toBe('0.1.0')
    expect(await git(fx.work, 'status', '--porcelain')).toBe('')
  })

  it('keeps a hand-edited version in the working tree', async () => {
    rejectPushes()
    writePkg(fx.work, '1.0.0')
    const head = await localHead()
    const r = await release(['--skip-checks', '--yes'])
    expect(r.code).toBe(1)
    expect(await localHead()).toBe(head)
    expect(await git(fx.work, 'tag', '-l')).toBe('')
    expect(pkgVersion()).toBe('1.0.0')
    expect(await git(fx.work, 'status', '--porcelain')).toBe('M package.json')
  })
})

describe('release.sh: checks', () => {
  const stubPnpm = (failOn?: string) => {
    const dir = join(root, `stub-${++n}`)
    mkdirSync(dir)
    const log = join(dir, 'calls.log')
    writeFileSync(
      join(dir, 'pnpm'),
      `#!/bin/sh\necho "$@" >> "${log}"\n${failOn ? `[ "$1" = "${failOn}" ] && exit 1\n` : ''}exit 0\n`
    )
    chmodSync(join(dir, 'pnpm'), 0o755)
    return { env: { PATH: `${dir}:${process.env.PATH}` }, calls: () => readFileSync(log, 'utf8').trim().split('\n') }
  }

  it('runs install, typecheck, test and build in order before releasing', async () => {
    const stub = stubPnpm()
    const r = await release(['patch', '--yes'], stub.env)
    expect(r.code).toBe(0)
    expect(stub.calls()).toEqual(['install --frozen-lockfile', 'typecheck', 'test', 'build'])
  })

  it('a failing check stops before any commit, tag or push', async () => {
    const stub = stubPnpm('test')
    const head = await localHead()
    const r = await release(['patch', '--yes'], stub.env)
    expect(r.code).toBe(1)
    expect(r.out).toContain('tests failed')
    expect(stub.calls()).toEqual(['install --frozen-lockfile', 'typecheck', 'test'])
    expect(await localHead()).toBe(head)
    expect(await remoteTags()).toBe('')
    expect(pkgVersion()).toBe('0.1.0')
  })

  it('--skip-checks runs none of them', async () => {
    const stub = stubPnpm()
    expect((await release(['patch', '--skip-checks', '--yes'], stub.env)).code).toBe(0)
    expect(() => stub.calls()).toThrow() // pnpm was never called, so no log file
  })
})

describe('release.sh: help', () => {
  it('prints usage and exits 0', async () => {
    const r = await release(['--help'])
    expect(r.code).toBe(0)
    expect(r.out).toContain('Usage: pnpm release')
    expect(r.out).toContain('Cloudflare')
  })
})
