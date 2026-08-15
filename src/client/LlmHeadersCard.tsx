/**
 * The llm-headers plugin card: a self-drawn form over the `llm-headers`
 * settings namespace. The section owning the `settings.plugin.item` slot only
 * stacks cards, so the card owns its chrome and its interactions.
 */

import { useEffect, useRef, useState } from 'react'
import type { CardSnapshot, ServerConfig } from './controller.ts'
import type { LlmHeadersLocale } from './locales.ts'

/** One editable header row in the draft. */
export interface HeaderRow {
  name: string
  value: string
}

/** The draft the user is editing; empty rows are dropped at save. */
export interface Draft {
  headers: HeaderRow[]
  urlPatterns: string[]
}

export interface LlmHeadersCardProps {
  /** The card's locale copy: a translate function over the card's dictionary. */
  t: (key: keyof LlmHeadersLocale) => string
  /** The controller's snapshot hook, injected by the slot renderer under the hooks key. */
  useLlmHeadersCard: (selector: (state: CardSnapshot) => unknown) => unknown
}

/** Seed a draft from a server section. */
export function draftOf(server: ServerConfig | undefined): Draft {
  return {
    headers: Object.entries(server?.headers ?? {} as Record<string, string>).map(([name, value]) => ({ name, value })),
    urlPatterns: [...(server?.urlPatterns ?? [])],
  }
}

/** Render the plugin card. */
export function LlmHeadersCard({ t, useLlmHeadersCard }: LlmHeadersCardProps) {
  const snapshot = useLlmHeadersCard((state) => state) as CardSnapshot
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => draftOf(snapshot.value))
  const [dirty, setDirty] = useState(false)
  const lastValue = useRef(snapshot.value)

  // Adopt a server value that arrived after the initial seed and clear the
  // draft only when it did not change under the user, so an external edit
  // surfaces while an in-progress draft stays put.
  useEffect(() => {
    if (snapshot.value !== lastValue.current && !dirty) {
      lastValue.current = snapshot.value
      setDraft(draftOf(snapshot.value))
    }
  }, [snapshot.value, dirty])

  if (!snapshot.available) {
    return (
      <div style={cardStyle}>
        <div style={cardTitle}>{t('title')}</div>
        <p style={hintStyle}>{t('unavailable')}</p>
      </div>
    )
  }

  // The channel owns no writable concept: a save is accepted unless the
  // Host's settings provider rejects it, which the response reports.
  const disabled = snapshot.saving

  const patchHeader = (index: number, field: 'name' | 'value', text: string) => {
    setDraft((previous) => {
      const headers = previous.headers.map((row, at) => at === index ? { ...row, [field]: text } : row)
      return { ...previous, headers }
    })
    setDirty(true)
  }

  const removeHeader = (index: number) => {
    setDraft((previous) => ({ ...previous, headers: previous.headers.filter((_, at) => at !== index) }))
    setDirty(true)
  }

  const addHeader = () => {
    setDraft((previous) => ({ ...previous, headers: [...previous.headers, { name: '', value: '' }] }))
    setDirty(true)
  }

  const patchPattern = (index: number, text: string) => {
    setDraft((previous) => ({ ...previous, urlPatterns: previous.urlPatterns.map((value, at) => at === index ? text : value) }))
    setDirty(true)
  }

  const removePattern = (index: number) => {
    setDraft((previous) => ({ ...previous, urlPatterns: previous.urlPatterns.filter((_, at) => at !== index) }))
    setDirty(true)
  }

  const addPattern = () => {
    setDraft((previous) => ({ ...previous, urlPatterns: [...previous.urlPatterns, ''] }))
    setDirty(true)
  }

  const save = async () => {
    const next: ServerConfig = {
      headers: Object.fromEntries(
        draft.headers.filter((row) => row.name.length > 0).map((row) => [row.name, row.value]),
      ),
      urlPatterns: draft.urlPatterns.filter((value) => value.length > 0),
    }
    const accepted = await snapshot.save(next)
    if (accepted) {
      lastValue.current = next
      setDraft(draftOf(next))
      setDirty(false)
    }
  }

  const discard = () => {
    setDraft(draftOf(lastValue.current))
    setDirty(false)
  }

  return (
    <div style={cardStyle} data-plugin-card="llm-headers">
      <button type="button" style={headerStyle} aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong style={cardTitle}>{t('title')}</strong>
        {dirty && <span style={dirtyBadgeStyle}>{t('dirtyHint')}</span>}
        <span style={chevronStyle}>{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div style={bodyStyle}>
          <p style={hintStyle}>{t('description')}</p>

          <div style={sectionTitle}>{t('headersTitle')}</div>
          <p style={hintStyle}>{t('headersHint')}</p>
          {draft.headers.map((row, index) => (
            <div key={index} style={rowStyle}>
              <input
                style={inputStyle}
                placeholder={t('headerName')}
                aria-label={t('headerName')}
                value={row.name}
                disabled={disabled}
                onChange={(event) => patchHeader(index, 'name', event.target.value)}
              />
              <input
                style={inputStyle}
                placeholder={t('headerValue')}
                aria-label={t('headerValue')}
                value={row.value}
                disabled={disabled}
                onChange={(event) => patchHeader(index, 'value', event.target.value)}
              />
              <button type="button" style={linkButtonStyle} disabled={disabled} onClick={() => removeHeader(index)}>
                {t('removeRow')}
              </button>
            </div>
          ))}
          <button type="button" style={addButtonStyle} disabled={disabled} onClick={addHeader}>
            ＋ {t('addHeader')}
          </button>

          <div style={sectionTitle}>{t('patternTitle')}</div>
          <p style={hintStyle}>{t('patternHint')}</p>
          {draft.urlPatterns.map((value, index) => (
            <div key={index} style={rowStyle}>
              <input
                style={inputStyle}
                placeholder={t('patternPlaceholder')}
                value={value}
                disabled={disabled}
                onChange={(event) => patchPattern(index, event.target.value)}
              />
              <button type="button" style={linkButtonStyle} disabled={disabled} onClick={() => removePattern(index)}>
                {t('removeRow')}
              </button>
            </div>
          ))}
          <button type="button" style={addButtonStyle} disabled={disabled} onClick={addPattern}>
            ＋ {t('addPattern')}
          </button>

          <div style={footerStyle}>
            <button type="button" style={primaryButtonStyle} disabled={disabled || !dirty} onClick={save}>
              {snapshot.saving ? t('saving') : t('save')}
            </button>
            <button type="button" style={buttonStyle} disabled={disabled || !dirty} onClick={discard}>
              {t('discard')}
            </button>
            {snapshot.failed && <span style={errorStyle}>{t('saveFailed')}</span>}
          </div>
        </div>
      )}
    </div>
  )
}

// The card draws its own chrome with inline styles; the Host theme tokens are
// exposed as CSS variables on :root, so the card stays theme-consistent
// without importing UI primitives.
const cardStyle = {
  border: '1px solid var(--dsw-alias-border-l2)',
  borderRadius: 10,
  background: 'var(--dsw-alias-bg-layer-2)',
  padding: '12px 14px',
}
const headerStyle = {
  width: '100%',
  display: 'flex' as const,
  alignItems: 'center' as const,
  gap: 10,
  background: 'transparent',
  border: 'none',
  padding: 0,
  font: 'inherit',
  textAlign: 'left' as const,
  cursor: 'pointer' as const,
}
const cardTitle = {
  flex: 1,
  color: 'var(--dsw-alias-label-primary)',
  fontSize: 14,
  fontWeight: 600,
}
const dirtyBadgeStyle = {
  color: 'var(--dsw-alias-label-secondary)',
  background: 'var(--dsw-alias-bg-module-platform)',
  borderRadius: 999,
  padding: '1px 8px',
  fontSize: 11,
}
const chevronStyle = { color: 'var(--dsw-alias-label-tertiary)' }
const bodyStyle = { marginTop: 10, display: 'flex' as const, flexDirection: 'column' as const, gap: 6 }
const sectionTitle = { color: 'var(--dsw-alias-label-secondary)', fontSize: 13, fontWeight: 500, marginTop: 10 }
const hintStyle = { color: 'var(--dsw-alias-label-tertiary)', fontSize: 12, margin: 0 }
const rowStyle = { display: 'flex' as const, gap: 8, alignItems: 'center' as const }
const inputStyle = {
  flex: 1,
  minWidth: 0,
  height: 32,
  border: '1px solid var(--dsw-alias-border-l2)',
  background: 'var(--dsw-alias-bg-layer-3)',
  color: 'var(--dsw-alias-label-primary)',
  borderRadius: 8,
  padding: '0 10px',
  fontSize: 13,
}
const addButtonStyle = {
  alignSelf: 'flex-start' as const,
  color: 'var(--dsw-alias-brand-primary)',
  background: 'transparent',
  border: 'none',
  padding: '4px 0',
  fontSize: 12,
  cursor: 'pointer' as const,
}
const linkButtonStyle = {
  color: 'var(--dsw-alias-label-secondary)',
  background: 'transparent',
  border: 'none',
  padding: 0,
  fontSize: 12,
  cursor: 'pointer' as const,
}
const footerStyle = { display: 'flex' as const, gap: 8, alignItems: 'center' as const, marginTop: 12 }
const buttonStyle = {
  height: 30,
  padding: '0 14px',
  borderRadius: 8,
  border: '1px solid var(--dsw-alias-border-l2)',
  background: 'var(--dsw-alias-bg-layer-3)',
  color: 'var(--dsw-alias-label-primary)',
  fontSize: 13,
  cursor: 'pointer' as const,
}
const primaryButtonStyle = {
  ...buttonStyle,
  background: 'var(--dsw-alias-brand-primary)',
  color: 'var(--dsw-alias-label-on-brand, #fff)',
  border: 'none',
}
const errorStyle = { color: 'var(--dsw-alias-label-error)', fontSize: 12 }