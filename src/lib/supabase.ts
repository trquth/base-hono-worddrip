import { ErrorCode, err } from '../common/http/error-code.ts'
import { httpRequest } from '../common/http/http-client.ts'

export type SupabaseCredentials = { url: string; apiKey: string }

const ERROR_MESSAGE = 'Could not read the vocabulary store.'

function supabaseError() {
  return err(502, ErrorCode.SUPABASE_ERROR, ERROR_MESSAGE)
}

/**
 * Base URL of the project (`https://<ref>.supabase.co`), with no trailing slash. A URL ending in `/rest/v1` (the REST
 * endpoint, as the GAS project stored it) gives the same base, so both forms work for the data and the pictures.
 */
const base = (url: string) => url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '')

/** Calls a Postgres function through PostgREST (`POST /rest/v1/rpc/<name>`). Any failure is a fixed 502 `SUPABASE_ERROR`. */
export async function rpc<T>(creds: SupabaseCredentials, name: string, args: Record<string, unknown>): Promise<T> {
  try {
    const res = await httpRequest<T>(`${base(creds.url)}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: creds.apiKey },
      json: args
    })
    if (!res.ok) throw supabaseError()
    return res.data
  } catch {
    throw supabaseError()
  }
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
