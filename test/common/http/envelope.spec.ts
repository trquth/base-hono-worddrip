import { Hono } from 'hono'
import { expect, it } from 'vitest'
import { envelope, failureBody, ok } from '../../../src/common/http/envelope.ts'

const isIso = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString() === v

it('ok wraps data in the success envelope with message OK and an ISO timestamp', async () => {
  const res = await new Hono().get('/', (c) => ok(c, { a: 1 })).request('/')
  expect(res.status).toBe(200)
  const body = (await res.json()) as { timestamp: string }
  expect(body).toEqual({ success: true, data: { a: 1 }, message: 'OK', timestamp: expect.any(String) })
  expect(isIso(body.timestamp)).toBe(true)
})

it('uses the data’s own string message', () => {
  expect(envelope({ message: 'Saved.', id: 1 }).message).toBe('Saved.')
  expect(envelope({ message: 42 }).message).toBe('OK')
  expect(envelope([{ message: 'x' }]).message).toBe('OK')
  expect(envelope(null).message).toBe('OK')
})

it('ok keeps a custom status', async () => {
  const res = await new Hono().get('/', (c) => ok(c, { id: 1 }, 201)).request('/')
  expect(res.status).toBe(201)
})

it('failureBody puts code, message and extra inside error, plus a timestamp', () => {
  const body = failureBody('TELEGRAM_ERROR', 'm', { retryAfterSeconds: 3 })
  expect(body).toEqual({
    success: false,
    error: { code: 'TELEGRAM_ERROR', message: 'm', retryAfterSeconds: 3 },
    timestamp: expect.any(String)
  })
  expect(isIso(body.timestamp)).toBe(true)
})
