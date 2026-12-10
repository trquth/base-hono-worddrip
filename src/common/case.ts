const snakeToCamel = (key: string) => key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())

/** Deep-converts the keys of plain objects (and arrays of them) from snake_case to camelCase. */
export function keysToCamel<T>(value: unknown): T {
  if (Array.isArray(value)) return value.map((item) => keysToCamel(item)) as T
  if (value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) out[snakeToCamel(key)] = keysToCamel(item)
    return out as T
  }
  return value as T
}
