import { useRef, type KeyboardEvent } from 'react'

import { openColorPickerPopover } from '../lib/colorPicker'
import { useT, type TranslationKey } from '../lib/i18n'
import { JOB_COLORS, hueOf, ownColor } from '../lib/jobGroups'

export const HUE_DISC = 'inline-flex rounded-pill p-0.5 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-text'
const RAINBOW_DISC = 'conic-gradient(var(--rb-0), var(--rb-1), var(--rb-2), var(--rb-3), var(--rb-4), var(--rb-5), var(--rb-6), var(--rb-7), var(--rb-0))'

/**
 * The colour of a job or a group: none, one of the row palette's eight as a
 * row of discs that behaves as one radio group, or one mixed in the picker
 * the accent colour uses, behind the last disc. The palette discs take the
 * palette's own variables, so they follow the colour mode and a palette
 * somebody picked under Look.
 */
export function HueChoice({ value, onChange, label }: { value?: string; onChange: (next: string | undefined) => void; label: string }) {
  const { t } = useT()
  const row = useRef<HTMLDivElement>(null)
  const own = useRef<HTMLButtonElement>(null)
  const choices = ['', ...JOB_COLORS]
  const mixed = ownColor(value)
  const current = mixed ? undefined : value && choices.includes(value) ? value : ''
  const tab = current ?? ''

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

  // The picker opens on the colour in force, so mixing starts from what shows.
  function mix() {
    if (!own.current) return
    const at = hueOf(value)
    const start = mixed ?? (at === undefined ? '' : getComputedStyle(own.current).getPropertyValue(`--rb-${at}`).trim())
    openColorPickerPopover(own.current, ownColor(start) ?? '#1d99f3', (hex) => onChange(hex))
  }

  return (
    <div className="flex flex-wrap items-center justify-start gap-2 sm:justify-end">
      <div ref={row} role="radiogroup" aria-label={label} className="contents">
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
              tabIndex={color === tab ? 0 : -1}
              onClick={() => onChange(color || undefined)}
              onKeyDown={(e) => step(e, at)}
              className={HUE_DISC}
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
      <button
        ref={own}
        type="button"
        aria-pressed={!!mixed}
        aria-label={mixed ? `${t('color.own')} ${mixed}` : t('color.own')}
        data-tip={mixed ? `${t('color.own')} ${mixed}` : t('color.ownHint')}
        onClick={mix}
        className={HUE_DISC}
        style={{ border: '2px solid', borderColor: mixed ? 'var(--stone-text)' : 'var(--stone-border)' }}
      >
        <span className="block h-6 w-6 rounded-pill" style={{ background: mixed ?? RAINBOW_DISC }} />
      </button>
    </div>
  )
}
