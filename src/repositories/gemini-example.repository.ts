import { AppError, ErrorCode, err } from '../common/http/error-code.ts'
import { generateExample, getModel, isModelProblem, listModels, rankModels, type GeminiCredentials } from '../lib/gemini.ts'
import type { ExampleInput, ExampleWriterInfo, WordExample } from '../models/vocabulary.ts'
import { ExampleRepository } from './example.repository.ts'
import type { StateRepository } from './state.repository.ts'

/** A key that is empty or `disabled` turns Gemini off: nothing is sent. */
const isSet = (value: string | undefined) => !!value && value.trim() !== '' && value.trim().toLowerCase() !== 'disabled'

/** One key for the whole bot (not per chat): the model that last answered and the ranked list it came from. */
export const GEMINI_MODEL_KEY = 'gemini-model'

/** How long a model list is trusted before Gemini is asked again, so a new model is picked up within a day. */
export const MODEL_REFRESH_MS = 24 * 60 * 60 * 1000

/** At most this many models per example, so a card never waits on every model (each has an 8 s timeout). */
export const MAX_MODEL_TRIES = 3

/** `discoveredAt` is empty when the list could not be read: the next call asks again. */
export type SavedGeminiModel = { model: string; candidates: string[]; discoveredAt: string }

type Plan = { order: string[]; candidates: string[]; discoveredAt: string; saved: SavedGeminiModel | null }

const reasonOf = (error: unknown) => (error instanceof AppError ? String(error.extra.reason ?? error.code) : 'UNKNOWN')

/**
 * Gemini with automatic model choice: once a day it lists the models this key may use and ranks the stable
 * Flash-Lite, then Flash, models newest first (`GEMINI_MODEL` last). Right after that refresh the newest model is
 * tried first; between refreshes the model that last answered is. A model problem (404, 429, 5xx, timeout) moves on to
 * the next model, up to `MAX_MODEL_TRIES`; a key problem fails at once. The model that answers is saved in `state`.
 */
export class GeminiExampleRepository extends ExampleRepository {
  constructor(
    private readonly creds: GeminiCredentials,
    private readonly state: StateRepository,
    private readonly now: () => number = Date.now
  ) {
    super()
  }

  private async plan(): Promise<Plan> {
    const saved = await this.state.get<SavedGeminiModel>(GEMINI_MODEL_KEY)
    const age = this.now() - Date.parse(saved?.discoveredAt ?? '')
    if (!(age >= 0 && age < MODEL_REFRESH_MS)) {
      try {
        const candidates = rankModels(await listModels(this.creds), this.creds.model)
        if (candidates.length) return { order: candidates, candidates, discoveredAt: new Date(this.now()).toISOString(), saved }
      } catch (error) {
        // A wrong key fails every model the same way: say so instead of trying them.
        if (error instanceof AppError && error.extra.reason === 'unauthorized') throw error
        console.error('gemini model list failed:', reasonOf(error))
      }
    }
    const candidates = saved?.candidates?.length ? saved.candidates : rankModels([], this.creds.model)
    const first = saved?.model && candidates.includes(saved.model) ? saved.model : null
    const order = first ? [first, ...candidates.filter((m) => m !== first)] : candidates
    return { order, candidates, discoveredAt: saved?.discoveredAt ?? '', saved }
  }

  /** Writes only when something changed (KV writes are limited). */
  private async remember(plan: Plan, model: string): Promise<void> {
    const next: SavedGeminiModel = { model, candidates: plan.candidates, discoveredAt: plan.discoveredAt }
    if (JSON.stringify(next) !== JSON.stringify(plan.saved)) await this.state.set(GEMINI_MODEL_KEY, next)
  }

  async generate(word: ExampleInput): Promise<WordExample | null> {
    if (!isSet(this.creds.apiKey)) return null
    const plan = await this.plan()
    let lastError: unknown = err(502, ErrorCode.GEMINI_ERROR, 'Could not generate an example.', { reason: 'model_not_found' })
    for (const model of plan.order.slice(0, MAX_MODEL_TRIES)) {
      try {
        const example = await generateExample({ ...this.creds, model }, word)
        await this.remember(plan, model)
        return example
      } catch (error) {
        if (!isModelProblem(error)) throw error
        console.error(`gemini model ${model} failed (${reasonOf(error)}), trying the next one`)
        lastError = error
      }
    }
    throw lastError
  }

  async checkConnection(): Promise<ExampleWriterInfo | null> {
    if (!isSet(this.creds.apiKey)) return null
    const plan = await this.plan()
    const info = await getModel({ ...this.creds, model: plan.order[0] ?? '' })
    return { ...info, candidates: plan.candidates, discoveredAt: plan.discoveredAt || null }
  }
}
