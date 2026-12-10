import { afterEach, describe, expect, it, vi } from 'vitest'
import { HttpClientError, httpRequest } from '../../../src/common/http/http-client.ts'

const SECRET_URL = 'https://api.example.com/bot123:SECRET/send'

function stub(impl: (url: string, init: RequestInit) => Promise<Response> | Response) {
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => impl(String(url), init ?? {}))
  vi.stubGlobal('fetch', fn)
  return fn
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

async function failure(promise: Promise<unknown>): Promise<HttpClientError> {
  try {
    await promise
  } catch (e) {
    return e as HttpClientError
  }
  throw new Error('expected the request to fail')
}

afterEach(() => vi.unstubAllGlobals())

describe('httpRequest', () => {
  it('defaults to GET with no body and no content-type', async () => {
    const f = stub(() => json({ a: 1 }))
    const res = await httpRequest<{ a: number }>(SECRET_URL)
    expect(res).toEqual({ status: 200, ok: true, data: { a: 1 } })
    const [url, init] = f.mock.calls[0]!
    expect(String(url)).toBe(SECRET_URL)
    expect(init?.method).toBe('GET')
    expect(init?.body).toBeUndefined()
    expect(init?.headers).toBeUndefined()
  })

  it('sends json as a JSON body with a content-type, keeping extra headers', async () => {
    const f = stub(() => json({ ok: true }))
    await httpRequest(SECRET_URL, { method: 'POST', json: { x: 'y' }, headers: { authorization: 'Bearer t' } })
    const init = f.mock.calls[0]![1]!
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ x: 'y' })
    expect(init.headers).toEqual({ 'content-type': 'application/json', authorization: 'Bearer t' })
  })

  it('returns a non-2xx status as data instead of throwing', async () => {
    stub(() => json({ ok: false, description: 'nope' }, 400))
    expect(await httpRequest(SECRET_URL)).toEqual({ status: 400, ok: false, data: { ok: false, description: 'nope' } })
  })

  it('passes a timeout signal (default and custom)', async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout')
    stub(() => json({}))
    await httpRequest(SECRET_URL)
    await httpRequest(SECRET_URL, { timeoutMs: 250 })
    expect(spy.mock.calls.map((c) => c[0])).toEqual([10_000, 250])
    spy.mockRestore()
  })

  it.each([
    ['a non-JSON body', () => new Response('<html>bad gateway</html>', { status: 502 })],
    ['an empty body', () => new Response('', { status: 200 })]
  ])('fails with invalid_json on %s', async (_name, make) => {
    stub(make)
    expect((await failure(httpRequest(SECRET_URL))).kind).toBe('invalid_json')
  })

  it.each([
    ['an empty body', () => new Response(null, { status: 204 })],
    ['a plain-text body', () => new Response('ok', { status: 200 })]
  ])('with lenient, %s gives undefined data and the status', async (_name, make) => {
    stub(make)
    const res = await httpRequest(SECRET_URL, { lenient: true })
    expect(res.data).toBeUndefined()
    expect(res.ok).toBe(true)
  })

  it('with lenient still parses a JSON body, and still fails on network errors', async () => {
    stub(() => json({ a: 1 }, 429))
    expect((await httpRequest(SECRET_URL, { lenient: true })).data).toEqual({ a: 1 })
    stub(() => {
      throw new TypeError('x')
    })
    expect((await failure(httpRequest(SECRET_URL, { lenient: true }))).kind).toBe('network')
  })

  it('fails with network when fetch throws', async () => {
    stub(() => {
      throw new TypeError(`fetch failed for ${SECRET_URL}`)
    })
    expect((await failure(httpRequest(SECRET_URL))).kind).toBe('network')
  })

  it.each(['TimeoutError', 'AbortError'])('fails with timeout on a %s', async (name) => {
    stub(() => {
      throw new DOMException('timed out', name)
    })
    expect((await failure(httpRequest(SECRET_URL))).kind).toBe('timeout')
  })

  it('fails with timeout when the body read is aborted', async () => {
    stub(() => ({ status: 200, ok: true, text: () => Promise.reject(new DOMException('t', 'TimeoutError')) }) as unknown as Response)
    expect((await failure(httpRequest(SECRET_URL))).kind).toBe('timeout')
  })

  it('keeps no URL, original message or cause in the error', async () => {
    stub(() => {
      throw new TypeError(`fetch failed for ${SECRET_URL}`, { cause: new Error(SECRET_URL) })
    })
    const e = await failure(httpRequest(SECRET_URL))
    expect(e).toBeInstanceOf(HttpClientError)
    expect(e.cause).toBeUndefined()
    expect(JSON.stringify({ m: e.message, s: e.stack?.split('\n')[0], k: e.kind })).not.toContain('SECRET')
    expect(String(e)).not.toContain('SECRET')
  })
})
