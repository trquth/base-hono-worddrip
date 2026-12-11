import { ErrorCode, err } from '../common/http/error-code.ts'
import { HttpClientError, httpRequest, type HttpResponse } from '../common/http/http-client.ts'

export type SupabaseCredentials = { url: string; apiKey: string }

const ERROR_MESSAGE = 'Could not read the vocabulary store.'

/** Why a Supabase read failed. Safe to show: none of these carries the URL or the key. */
export type SupabaseFailureReason =
  | 'not_configured'
  | 'unauthorized'
  | 'not_found'
  | 'timeout'
  | 'unreachable'
  | 'invalid_response'
  | 'http_error'

/** Only a code like `PGRST202` or `42501` is passed on: never Supabase's free text, which could echo a value. */
const UPSTREAM_CODE = /^[A-Z0-9]{1,12}$/

function supabaseError(reason: SupabaseFailureReason, upstreamStatus?: number, upstreamCode?: unknown) {
  return err(502, ErrorCode.SUPABASE_ERROR, ERROR_MESSAGE, {
    reason,
    ...(upstreamStatus !== undefined ? { upstreamStatus } : {}),
    ...(typeof upstreamCode === 'string' && UPSTREAM_CODE.test(upstreamCode) ? { upstreamCode } : {})
  })
}

function reasonForStatus(status: number): SupabaseFailureReason {
  if (status === 401 || status === 403) return 'unauthorized'
  if (status === 404) return 'not_found'
  return 'http_error'
}

/**
 * Base URL of the project (`https://<ref>.supabase.co`), with no trailing slash. A URL ending in `/rest/v1` (the REST
 * endpoint, as the GAS project stored it) gives the same base, so both forms work for the data and the pictures.
 */
const base = (url: string) => url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '')

/**
 * Calls a Postgres function through PostgREST (`POST /rest/v1/rpc/<name>`). Any failure is 502 `SUPABASE_ERROR` with
 * the fixed message and `extra.reason` (plus Supabase's `upstreamStatus` and a code-like `upstreamCode` when it
 * answered); the URL and key never appear.
 */
export async function rpc<T>(creds: SupabaseCredentials, name: string, args: Record<string, unknown>): Promise<T> {
  if (!creds.url?.trim() || !creds.apiKey?.trim()) throw supabaseError('not_configured')

  let res: HttpResponse<T>
  try {
    res = await httpRequest<T>(`${base(creds.url)}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: creds.apiKey },
      json: args,
      // An error page may not be JSON: keep the status so the reason is still known.
      lenient: true
    })
  } catch (error) {
    throw supabaseError(error instanceof HttpClientError && error.kind === 'timeout' ? 'timeout' : 'unreachable')
  }
  if (!res.ok) {
    const code = (res.data as { code?: unknown } | undefined)?.code
    throw supabaseError(reasonForStatus(res.status), res.status, code)
  }
  if (res.data === undefined) throw supabaseError('invalid_response', res.status)
  return res.data
}

/** Public URL of a file in the storage bucket that holds the word pictures. */
export function wordImageUrl(creds: SupabaseCredentials, category: string, picture: string): string {
  return `${base(creds.url)}/storage/v1/object/public/mc2-1000-basic-words-images/${category}__${picture}`
}

/** Whether a public URL answers 200 to a HEAD request. Never throws. */
export async function urlExists(url: string): Promise<boolean> {
  try {
    const res = await globalThis.fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10_000) })
    return res.status === 200
  } catch {
    return false
  }
}
