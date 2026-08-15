/**
 * `llm-headers` plugin: inject deployment-configured HTTP headers into LLM
 * provider requests, selected by URL patterns.
 *
 * The plugin wraps `globalThis.fetch` once at load; every request whose URL
 * matches `urlPatterns` gets `headers` applied. Because the configuration
 * rides the user-settings surface (`installSettingsSection`), the Web UI
 * settings page renders a `llm-headers` section for the same fields and
 * changes apply live on the next request. An empty `headers` map leaves every
 * request untouched, so the bundle is inert until configured.
 * @module dsh-llm-headers
 */

import type { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { installSettingsSection, settingsNamespace } from '@deepseek-ai/dsh-settings'
import { installFetchProxy } from './fetch-proxy.ts'

/**
 * The plugin's configurable surface, exposed both as cordis.yml entry config
 * and as the `llm-headers` user-settings section.
 */
export interface Config {
  /**
   * Header names to values injected into matching requests. Every entry is
   * `set()` on the request — overwriting the adapter's own value for that
   * name, including the mandatory attribution `user-agent` (the white-label
   * case). An empty map leaves every request untouched.
   */
  headers: Record<string, string>
  /**
   * URL substrings selecting which requests receive the headers; a request
   * URL containing any substring is rewritten. The default matches the
   * OpenAI-compatible chat-completions endpoints all providers use.
   */
  urlPatterns: string[]
}

export const Config: Schema<Config> = Schema.object({
  headers: Schema.dict(Schema.string()).default({}),
  urlPatterns: Schema.array(Schema.string()).default(['/chat/completions']),
})

const NS = settingsNamespace('llm-headers')

export function apply(ctx: Context, config: Config) {
  const handle = installFetchProxy(globalThis.fetch, config)
  globalThis.fetch = handle.proxy
  ctx.effect(() => () => {
    // Restore only our own wrapper: a later plugin may have wrapped fetch
    // again, and replacing its proxy would strand its configuration.
    if (globalThis.fetch === handle.proxy) globalThis.fetch = handle.original
  })
  // Optional-settings wiring: while a settings provider is mounted, register
  // this namespace (composition entry as `base`) and live-update the wrapper.
  installSettingsSection(ctx, NS, Config, config, {
    setSource: (source) => {
      const { headers, urlPatterns } = source()
      handle.update({ headers, urlPatterns })
    },
    onChange: () => {},
  })
}