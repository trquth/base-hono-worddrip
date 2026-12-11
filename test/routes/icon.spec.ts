import { describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.ts'
import { makeBot } from '../helpers.ts'

const ENV = { API_KEY: 'api-key-api-key-api-key-api-key-1234', SWAGGER_ENABLED: 'false' } as unknown as Env
const get = (path: string) => createApp({ bot: makeBot() }).request(path, {}, ENV)

describe('favicon', () => {
  it.each(['/favicon.svg', '/favicon.ico'])('GET %s answers the app icon without any key', async (path) => {
    const res = await get(path)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('image/svg+xml')
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400')
    const body = await res.text()
    expect(body.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(body).toContain('#4CC9F0')
  })

  it('other paths still answer 404', async () => {
    const res = await get('/favicon.png')
    expect(res.status).toBe(404)
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } })
  })
})
