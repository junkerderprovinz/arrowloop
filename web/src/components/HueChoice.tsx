import { useRef, type KeyboardEvent } from 'react'

import { useT, type TranslationKey } from '../lib/i18n'
import { JOB_COLORS } from '../lib/jobGroups'

/**
 * The colour of a job or a group: none, or one of the row palette's eight,
 * as a row of discs that behaves as one radio group. The discs take the
 * palette's own variables, so they follow the colour mode and a palette
 * somebody picked under Look.
 */
export function HueChoice({ value, onChange, label }: { value?: string; onChange: (next: string | undefined) => void; label: string }) {
  const { t } = useT()
  const row = useRef<HTMLDivElement>(null)
  const choices = ['', ...JOB_COLORS]
  const current = value && choices.includes(value) ? value : ''

  // Arrow keys move along the row and choose, as in any radio group. Left and
  // right follow the reading direction.
  function step(e: KeyboardEvent<HTMLButtonElement>, at: number) {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const by = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    const next = (at + by + choices.length) % choices.length
    onChange(choices[next] || undefined)
    row.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }

  return (
    <div ref={row} role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-2">
      {choices.map((color, at) => {
        const chosen = color === current
        const name = color ? t(`color.${color}` as TranslationKey) : t('color.none')
        return (
          <button
            key={color || 'none'}
            type="button"
            role="radio"
            aria-checked={chosen}
            aria-label={name}
            data-tip={name}
            tabIndex={chosen ? 0 : -1}
            onClick={() => onChange(color || undefined)}
            onKeyDown={(e) => step(e, at)}
            className="inline-flex rounded-pill p-0.5 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-text"
            style={{ border: '2px solid', borderColor: chosen ? 'var(--stone-text)' : 'var(--stone-border)' }}
          >
            <span
              className="block h-6 w-6 rounded-pill"
              style={
                color
                  ? { background: `var(--rb-${at - 1})` }
                  : { background: 'linear-gradient(135deg, transparent 46%, var(--stone-textSub) 46%, var(--stone-textSub) 54%, transparent 54%)' }
              }
            />
          </button>
        )
      })}
    </div>
  )
}
