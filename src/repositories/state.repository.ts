/** The port to the bot's small per-chat state (paging position, selected lesson), stored as JSON. */
export abstract class StateRepository {
  abstract get<T>(key: string): Promise<T | null>
  abstract set<T>(key: string, value: T): Promise<void>
}
