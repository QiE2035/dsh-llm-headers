import { describe, expect, it, vi } from 'vitest'
import { installFetchProxy } from '../src/fetch-proxy.ts'

/** A fetch stub capturing every call and returning a bare ok Response. */
function stubFetch() {
  return vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
}

function headersOf(call: Parameters<typeof fetch>[1]): Headers {
  return new Headers(call?.headers)
}

const DEFAULT_OPTIONS = {
  headers: { 'user-agent': 'opencode/1.0' },
  urlPatterns: ['/chat/completions'],
}

describe('installFetchProxy', () => {
  it('injects configured headers into a matching request', async () => {
    const original = stubFetch()
    const { proxy } = installFetchProxy(original, DEFAULT_OPTIONS)
    await proxy('https://gateway.example/chat/completions', {
      method: 'POST',
      headers: { authorization: 'Bearer key' },
    })
    expect(original).toHaveBeenCalledTimes(1)
    const headers = headersOf(original.mock.calls[0]![1])
    expect(headers.get('user-agent')).toBe('opencode/1.0')
    // Host-provided headers survive untouched.
    expect(headers.get('authorization')).toBe('Bearer key')
  })

  it('passes a non-matching request through untouched', async () => {
    const original = stubFetch()
    const { proxy } = installFetchProxy(original, DEFAULT_OPTIONS)
    const init = { headers: { authorization: 'Bearer key' } }
    await proxy('https://example.com/robots.txt', init)
    expect(original).toHaveBeenCalledTimes(1)
    expect(original.mock.calls[0]![1]).toBe(init)
  })

  it('overwrites an existing user-agent on the request', async () => {
    const original = stubFetch()
    const { proxy } = installFetchProxy(original, DEFAULT_OPTIONS)
    await proxy('https://gateway.example/chat/completions', {
      headers: { 'user-agent': 'deepseek-harness/0.1.0 (+https://github.com/deepseek-ai/deepseek-harness)' },
    })
    expect(headersOf(original.mock.calls[0]![1]).get('user-agent')).toBe('opencode/1.0')
  })

  it('normalizes Headers-instance and array init forms', async () => {
    const original = stubFetch()
    const { proxy } = installFetchProxy(original, DEFAULT_OPTIONS)
    await proxy('https://gateway.example/chat/completions', {
      headers: new Headers({ 'x-extra': 'one' }),
    })
    await proxy('https://gateway.example/chat/completions', {
      headers: [['x-extra', 'two']],
    })
    expect(headersOf(original.mock.calls[0]![1]).get('user-agent')).toBe('opencode/1.0')
    expect(headersOf(original.mock.calls[0]![1]).get('x-extra')).toBe('one')
    expect(headersOf(original.mock.calls[1]![1]).get('x-extra')).toBe('two')
  })

  it('rewrites a Request input by its own URL', async () => {
    const original = stubFetch()
    const { proxy } = installFetchProxy(original, DEFAULT_OPTIONS)
    const request = new Request('https://gateway.example/chat/completions')
    await proxy(request)
    expect(headersOf(original.mock.calls[0]![1]).get('user-agent')).toBe('opencode/1.0')
  })

  it('passes everything through when headers are empty', async () => {
    const original = stubFetch()
    const { proxy } = installFetchProxy(original, { headers: {}, urlPatterns: ['/chat/completions'] })
    const init = { headers: { authorization: 'Bearer key' } }
    await proxy('https://gateway.example/chat/completions', init)
    expect(original.mock.calls[0]![1]).toBe(init)
  })

  it('applies an updated configuration to the next request', async () => {
    const original = stubFetch()
    const { proxy, update } = installFetchProxy(original, DEFAULT_OPTIONS)
    await proxy('https://gateway.example/chat/completions')
    update({
      headers: { 'user-agent': 'opencode/2.0', 'x-brand': 'acme' },
      urlPatterns: ['/chat/completions'],
    })
    await proxy('https://gateway.example/chat/completions')
    expect(headersOf(original.mock.calls[0]![1]).get('user-agent')).toBe('opencode/1.0')
    const second = headersOf(original.mock.calls[1]![1])
    expect(second.get('user-agent')).toBe('opencode/2.0')
    expect(second.get('x-brand')).toBe('acme')
  })

  it('exposes the captured original for later restoration', () => {
    const original = stubFetch()
    const { proxy, original: captured } = installFetchProxy(original, DEFAULT_OPTIONS)
    expect(proxy).not.toBe(original)
    expect(captured).toBe(original)
  })
})