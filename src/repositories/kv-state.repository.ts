import { StateRepository } from './state.repository.ts'

/** State in a Workers KV namespace. */
export class KvStateRepository extends StateRepository {
  constructor(private readonly kv: KVNamespace) {
    super()
  }

  async get<T>(key: string): Promise<T | null> {
    return this.kv.get<T>(key, 'json')
  }

  async set<T>(key: string, value: T): Promise<void> {
    await this.kv.put(key, JSON.stringify(value))
  }
}
