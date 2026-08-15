/**
 * The card's server snapshot: reads the `llm-headers` namespace through the
 * settings wire and writes the user's draft with one revision-fenced mutate.
 * The card owns no persistence: every write goes through the Host document,
 * so the same change arrives at the plugin's `installSettingsSection` hook.
 */

import type { NamespaceView, SettingsWire } from './settings-wire.ts'

/** The subset of the namespace section this card edits. */
export interface ServerConfig {
  headers: Record<string, string>
  urlPatterns: string[]
}

/** The card's read state, published to the renderer. */
export interface CardSnapshot {
  /** False while the namespace is not served to this client; the card renders nothing. */
  available: boolean
  /** Whether the Host document accepts writes. */
  writable: boolean
  /** The last accepted resolved section; undefined before the first load. */
  value: ServerConfig | undefined
  /** Namespace revision fencing the next write. */
  revision: number | undefined
  /** Whether a save is crossing the wire. */
  saving: boolean
  /** Whether the last save was rejected; cleared by the next edit or save. */
  failed: boolean
  /** Persist a new section value with the latest known revision. */
  save: (next: ServerConfig) => Promise<boolean>
}

/** The plugin's namespace on the Host settings document. */
export const SETTINGS_NS = 'llm-headers'

export class LlmHeadersController {
  private readonly listeners = new Set<() => void>()
  private attempts = 0
  private snapshot: CardSnapshot = {
    available: false,
    writable: false,
    value: undefined,
    revision: undefined,
    saving: false,
    failed: false,
    save: (next) => this.save(next),
  }

  /** @param api - the settings wire face from the connection. */
  constructor(private readonly api: SettingsWire) {}

  /** @returns the current snapshot; stable until the next change. */
  getSnapshot(): CardSnapshot {
    return this.snapshot
  }

  /** Observe snapshot replacements. @param listener - called after each change. @returns the disposer. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  /** Refresh the server snapshot. @returns settlement once the read settled. */
  async load(): Promise<void> {
    this.attempts += 1
    const response = await this.api.describe({})
    if (!response.result.ok) {
      this.publish({ available: false, writable: false, value: undefined, revision: undefined })
      return
    }
    const { namespaces, writable } = response.result.value
    const view: NamespaceView | undefined = namespaces.find((candidate) => candidate.ns === SETTINGS_NS)
    if (view === undefined) {
      this.publish({ available: false, writable, value: undefined, revision: undefined })
      return
    }
    this.publish({
      available: true,
      writable,
      value: normalize(valueOf(view)),
      revision: view.revision,
    })
  }

  /**
   * Persist a new section value with the latest known revision.
   * @param next - the section the user's draft became.
   * @returns whether the Host accepted the write.
   */
  async save(next: ServerConfig): Promise<boolean> {
    const revision = this.snapshot.revision
    this.snapshot = { ...this.snapshot, saving: true }
    this.notify()
    try {
      const response = await this.api.mutate({
        ns: SETTINGS_NS,
        ops: [
          { op: 'set', path: ['headers'], value: next.headers },
          { op: 'set', path: ['urlPatterns'], value: next.urlPatterns },
        ],
        ...revision === undefined ? {} : { expectedRevision: revision },
      })
      const accepted = response.result.ok
      this.publish({ ...this.snapshot, saving: false, failed: !accepted, value: accepted ? next : this.snapshot.value })
      return accepted
    } catch {
      this.publish({ ...this.snapshot, saving: false, failed: true })
      return false
    }
  }

  private publish(patch: Partial<CardSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch }
    this.notify()
  }

  private notify(): void {
    for (const listener of this.listeners) listener()
  }

  /** Whether the initial registration retry budget is spent. */
  attemptsExhausted(): boolean {
    return this.attempts >= 5
  }
}

/** Read the user-overridden section from a view: the raw user section is the value this card edits. */
function valueOf(view: NamespaceView): unknown {
  return view.user ?? view.value
}

/** Narrow an arbitrary section into the shape this card edits, tolerating absent fields. */
function normalize(section: unknown): ServerConfig {
  const raw = (section ?? {}) as { headers?: unknown; urlPatterns?: unknown }
  const headers: Record<string, string> = {}
  if (typeof raw.headers === 'object' && raw.headers !== null) {
    for (const [name, value] of Object.entries(raw.headers)) {
      if (typeof value === 'string') headers[name] = value
    }
  }
  const urlPatterns = Array.isArray(raw.urlPatterns)
    ? raw.urlPatterns.filter((value): value is string => typeof value === 'string')
    : []
  return { headers, urlPatterns }
}