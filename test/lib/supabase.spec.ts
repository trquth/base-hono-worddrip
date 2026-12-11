import { afterEach, describe, expect, it, vi } from 'vitest'
import { keysToCamel } from '../../src/common/case.ts'
import type { AppError } from '../../src/common/http/error-code.ts'
import { rpc, urlExists, wordImageUrl } from '../../src/lib/supabase.ts'

const creds = { url: 'https://proj.supabase.co/', apiKey: 'anon-key' }
afterEach(() => vi.unstubAllGlobals())

const failure = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a failure') }, (e: unknown) => e as AppError)

describe('supabase client', () => {
  it('rpc posts the arguments to the function with the api key', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify([{ a: 1 }])))
    vi.stubGlobal('fetch', f)
    expect(await rpc(creds, 'get_x', { page_number: 1 })).toEqual([{ a: 1 }])
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://proj.supabase.co/rest/v1/rpc/get_x')
    expect(init.headers).toMatchObject({ apikey: 'anon-key' })
    expect(JSON.parse(init.body as string)).toEqual({ page_number: 1 })
  })

  it('rpc failure (status or network) is a fixed 502 SUPABASE_ERROR without the key', async () => {
    for (const impl of [async () => new Response('{"message":"anon-key"}', { status: 401 }), async () => { throw new Error('anon-key') }]) {
      vi.stubGlobal('fetch', vi.fn(impl))
      const error = await rpc(creds, 'x', {}).catch((e) => e)
      expect(error).toMatchObject({ status: 502, code: 'SUPABASE_ERROR', message: 'Could not read the vocabulary store.' })
    }
  })

  it.each([
    ['401', () => new Response('{"message":"Invalid API key"}', { status: 401 }), { reason: 'unauthorized', upstreamStatus: 401 }],
    ['403', () => new Response('{"code":"42501","message":"permission denied"}', { status: 403 }), { reason: 'unauthorized', upstreamStatus: 403, upstreamCode: '42501' }],
    ['404 PGRST202', () => new Response('{"code":"PGRST202","message":"Could not find the function"}', { status: 404 }), { reason: 'not_found', upstreamStatus: 404, upstreamCode: 'PGRST202' }],
    ['404 HTML page', () => new Response('<html>Not Found</html>', { status: 404 }), { reason: 'not_found', upstreamStatus: 404 }],
    ['500', () => new Response('{"code":"XX000"}', { status: 500 }), { reason: 'http_error', upstreamStatus: 500, upstreamCode: 'XX000' }],
    ['200 that is not JSON', () => new Response('<html>ok</html>', { status: 200 }), { reason: 'invalid_response', upstreamStatus: 200 }],
    ['a free-text code', () => new Response('{"code":"bad key anon-key"}', { status: 400 }), { reason: 'http_error', upstreamStatus: 400 }]
  ])('rpc failure %s gives the reason and what Supabase answered, without the URL or key', async (_name, respond, extra) => {
    vi.stubGlobal('fetch', vi.fn(async () => respond()))
    const error = await failure(rpc(creds, 'x', {}))
    expect(error).toMatchObject({ status: 502, code: 'SUPABASE_ERROR', message: 'Could not read the vocabulary store.' })
    expect(error.extra).toEqual(extra)
    expect(JSON.stringify(error.extra)).not.toMatch(/anon-key|proj\.supabase/)
  })

  it('rpc tells a timeout from an unreachable Supabase', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }) }))
    expect((await failure(rpc(creds, 'x', {}))).extra).toEqual({ reason: 'timeout' })
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('connect failed https://proj.supabase.co anon-key') }))
    expect((await failure(rpc(creds, 'x', {}))).extra).toEqual({ reason: 'unreachable' })
  })

  it.each([{ url: '', apiKey: 'anon-key' }, { url: 'https://proj.supabase.co', apiKey: '  ' }])(
    'rpc without a URL or key is not_configured and calls nothing',
    async (missing) => {
      const f = vi.fn()
      vi.stubGlobal('fetch', f)
      expect((await failure(rpc(missing, 'x', {}))).extra).toEqual({ reason: 'not_configured' })
      expect(f).not.toHaveBeenCalled()
    }
  )

  it('builds the public picture URL', () => {
    expect(wordImageUrl(creds, 'schools', 'a.png')).toBe(
      'https://proj.supabase.co/storage/v1/object/public/mc2-1000-basic-words-images/schools__a.png'
    )
  })

  it.each([
    'https://proj.supabase.co',
    'https://proj.supabase.co/',
    'https://proj.supabase.co/rest/v1',
    'https://proj.supabase.co/rest/v1/'
  ])('accepts the project URL with or without /rest/v1 (%s)', async (url) => {
    const f = vi.fn(async () => new Response('[]'))
    vi.stubGlobal('fetch', f)
    await rpc({ ...creds, url }, 'get_x', {})
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe('https://proj.supabase.co/rest/v1/rpc/get_x')
    expect(wordImageUrl({ ...creds, url }, 'schools', 'a.png')).toBe(
      'https://proj.supabase.co/storage/v1/object/public/mc2-1000-basic-words-images/schools__a.png'
    )
  })

  it('urlExists is true only for a 200 and never throws', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })))
    expect(await urlExists('https://x')).toBe(true)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })))
    expect(await urlExists('https://x')).toBe(false)
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down') }))
    expect(await urlExists('https://x')).toBe(false)
  })
})

describe('keysToCamel', () => {
  it('converts nested keys and leaves values alone', () => {
    expect(keysToCamel([{ en_word: 'a', total_pages: 2, nested: { vi_title: 'b' } }, 'x_y', null])).toEqual([
      { enWord: 'a', totalPages: 2, nested: { viTitle: 'b' } },
      'x_y',
      null
    ])
  })
})
