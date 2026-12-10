export type HttpClientErrorKind = 'network' | 'timeout' | 'invalid_json'

/**
 * A request that produced no usable JSON response. It deliberately keeps no URL, no cause and no
 * original message: those can carry secrets (e.g. a bot token inside the URL).
 */
export class HttpClientError extends Error {
  readonly kind: HttpClientErrorKind

  constructor(kind: HttpClientErrorKind) {
    super(`HTTP request failed: ${kind}`)
    this.name = 'HttpClientError'
    this.kind = kind
  }
}

export type HttpRequestOptions = {
  method?: string
  headers?: Record<string, string>
  /** Sent as a JSON body with `content-type: application/json`. */
  json?: unknown
  /** Default 10 000. */
  timeoutMs?: number
  /**
   * For services whose success body is empty or not JSON (e.g. webhooks answering 204 or `ok`): an empty or
   * non-JSON body gives `data` undefined instead of throwing. Only the status then tells success.
   */
  lenient?: boolean
}

export type HttpResponse<T> = {
  status: number
  ok: boolean
  data: T
}

const DEFAULT_TIMEOUT_MS = 10_000

/**
 * The one way to call another service: a timeout, JSON in and out, and failures that never leak the URL.
 * A non-2xx status is returned (callers read error bodies); only a missing or non-JSON response throws.
 */
export async function httpRequest<T = unknown>(url: string, options: HttpRequestOptions = {}): Promise<HttpResponse<T>> {
  const { method = 'GET', headers, json, timeoutMs = DEFAULT_TIMEOUT_MS, lenient = false } = options
  const init: RequestInit = {
    method,
    headers: json === undefined ? headers : { 'content-type': 'application/json', ...headers },
    signal: AbortSignal.timeout(timeoutMs)
  }
  if (json !== undefined) init.body = JSON.stringify(json)

  let res: Response
  try {
    res = await globalThis.fetch(url, init)
  } catch (error) {
    throw new HttpClientError(isTimeout(error) ? 'timeout' : 'network')
  }

  let raw: string
  try {
    raw = await res.text()
  } catch (error) {
    throw new HttpClientError(isTimeout(error) ? 'timeout' : 'network')
  }
  try {
    return { status: res.status, ok: res.ok, data: JSON.parse(raw) as T }
  } catch {
    if (lenient) return { status: res.status, ok: res.ok, data: undefined as T }
    throw new HttpClientError('invalid_json')
  }
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
}
