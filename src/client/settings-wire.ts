/**
 * The settings wire face this card needs — hand-written instead of imported
 * from a client package on purpose. The browser half must only depend on
 * contracts the Host service implements (see `dsh-settings` SettingsProvider),
 * never on a client-package type that drifts between releases while the Host
 * keeps the same service.
 * @module dsh-llm-headers/client/settings-wire
 */

/** One field write against a namespace section. */
export interface SettingsOp {
  op: 'set' | 'unset'
  path: string[]
  value?: unknown
}

/** One namespace as the Host surfaces it to configuration surfaces. */
export interface NamespaceView {
  ns: string
  /** Serialized schemastery schema. */
  schema: unknown
  /** Current resolved value (schema defaults, base layer, user layer). */
  value: unknown
  /** Monotonic revision of the raw user section; fence a write with it. */
  revision: number
  /** Registrant's composition base layer, when declared. */
  base?: unknown
  /** Raw user section, when one exists. */
  user?: unknown
}

/** `describe` wire result. */
export interface SettingsDescribeResult {
  result: {
    ok: boolean
    value: {
      namespaces: NamespaceView[]
      writable: boolean
    }
  }
}

/** `mutate` wire result. */
export interface SettingsMutateResult {
  result: {
    ok: boolean
    value?: unknown
  }
}

/** The settings RPC surface on the connection's api. */
export interface SettingsWire {
  describe(args: { redactSecrets?: boolean }): Promise<SettingsDescribeResult>
  mutate(args: {
    ns: string
    ops: SettingsOp[]
    expectedRevision?: number
  }): Promise<SettingsMutateResult>
}