import { useRef } from 'react'

import { openColorPickerPopover } from '../lib/colorPicker'
import { useT } from '../lib/i18n'

/** The picker's accessible names in the reader's language. */
function usePickerText() {
  const { t } = useT()
  return { area: t('picker.area'), hue: t('picker.hue'), hex: t('picker.hex') }
}

/**
 * One colour disc: a bordered wrapper around a smaller disc, so the row never
 * shifts. The radius follows the shape engine.
 */
function Disc({
  hex,
  label,
  onEdit,
}: {
  hex: string
  label: string
  onEdit: (anchor: HTMLButtonElement, hex: string) => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  return (
    <span
      className="inline-flex transition-transform hover:scale-110"
      style={{
        borderRadius: 'var(--radius-pill)',
        border: '2px solid var(--stone-border)',
      }}
    >
      <button
        ref={button}
        type="button"
        data-tip={label}
        aria-label={label}
        onClick={() => button.current && onEdit(button.current, hex)}
        className="h-7 w-7"
        style={{ background: hex, borderRadius: 'var(--radius-pill)' }}
      />
    </span>
  )
}

/**
 * The palette row. Every colour is in force at once, so there is no selection
 * and a click edits.
 */
export function PaletteSwatches({
  palette,
  onChange,
  disabled,
}: {
  palette: string[]
  onChange: (next: string[]) => void
  /** Set while the rainbow is off, when nothing reads the palette. */
  disabled?: boolean
}) {
  const text = usePickerText()
  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${disabled ? 'pointer-events-none opacity-50' : ''}`}
    >
      {palette.map((hex, i) => (
        <Disc
          key={`${i}-${hex}`}
          hex={hex}
          label={hex.toUpperCase()}
          onEdit={(anchor, current) =>
            openColorPickerPopover(
              anchor,
              current,
              (next) => {
                const copy = [...palette]
                copy[i] = next
                onChange(copy)
              },
              { text },
            )
          }
        />
      ))}
    </div>
  )
}
