/**
 * Browser caller for the plugin's own `/llm-headers` RPC channel.
 *
 * The Host half registers the channel with Connection's generic RPC registry
 * (`ctx.connection.rpc.handle`), which serves any browser POST carrying the
 * standard client-request envelope. That envelope — `{ type, rpcId, method,
 * payload }` in, `{ type, rpcId, result }` out — is the same shape the web
 * connection client uses for its own channels, reimplemented here so this
 * plugin's bundle imports no client package value. The channel bypasses the
 * settings RPC allowlist, which is what lets an out-of-tree plugin's
 * namespace reach the browser at all.
 * @module dsh-llm-headers/client/headers-wire
 */

/** Result of one channel call: value for a success, structured error for a failure. */
export type WireResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: string; message: string; details: Record<string, unknown> } }

/** The section this card reads and writes. */
export interface HeadersSection {
  headers: Record<string, string>
  urlPatterns: string[]
}

/** Response envelope for one unary RPC call. */
interface ServerResponse {
  type: 'server-response'
  rpcId: string
  result: WireResult<unknown>
}

/**
 * Call one endpoint on the plugin's RPC channel.
 * @param endpoint - channel-relative endpoint (`get` or `set`).
 * @param payload - channel-owned request payload.
 * @returns the channel's result, or throws on transport failure.
 */
export async function callHeadersRpc(endpoint: string, payload: unknown): Promise<WireResult<unknown>> {
  const base = globalThis.location?.origin !== undefined && globalThis.location.origin !== 'null'
    ? globalThis.location.origin
    : 'http://dsh.internal'
  const rpcId = crypto.randomUUID()
  const response = await globalThis.fetch(new URL(`/llm-headers/${endpoint}`, base), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId, method: endpoint, payload }),
  })
  if (!response.ok) {
    throw new Error(`llm-headers RPC ${endpoint}: HTTP ${response.status}`)
  }
  const envelope = await response.json() as ServerResponse
  if (envelope.rpcId !== rpcId) {
    throw new Error(`llm-headers RPC ${endpoint}: rpcId mismatch`)
  }
  return envelope.result
}

/** Read the resolved section from the Host. */
export async function loadSection(): Promise<WireResult<{ value: HeadersSection }>> {
  return callHeadersRpc('get', {}) as Promise<WireResult<{ value: HeadersSection }>>
}

/** Wholesale-replace the user section on the Host. */
export async function saveSection(section: HeadersSection): Promise<WireResult<{ value: HeadersSection }>> {
  return callHeadersRpc('set', { section }) as Promise<WireResult<{ value: HeadersSection }>>
}