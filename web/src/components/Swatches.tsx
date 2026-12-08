import { useRef } from 'react'

import { SYSTEM_ACCENT } from '../lib/appearance'
import { openColorPickerPopover } from '../lib/colorPicker'
import { contrastOn } from '../lib/contrast'
import { useT } from '../lib/i18n'
import { IconAccentSystem } from './glyphs'

/** The picker's accessible names in the reader's language. */
function usePickerText() {
  const { t } = useT()
  return { area: t('picker.area'), hue: t('picker.hue'), hex: t('picker.hex') }
}

/**
 * One colour disc: a bordered wrapper around a smaller disc, so selecting it
 * changes only the border colour and the row never shifts. The radius follows
 * the shape engine.
 */
function Disc({
  hex,
  label,
  active,
  onSelect,
  onEdit,
}: {
  hex: string
  label: string
  /** Whether this swatch's own colour is the one currently in force. */
  active?: boolean
  onSelect?: () => void
  onEdit: (anchor: HTMLButtonElement, hex: string) => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  return (
    <span
      onClick={onSelect}
      className="inline-flex transition-transform hover:scale-110"
      style={{
        borderRadius: 'var(--radius-pill)',
        border: '2px solid',
        borderColor: active ? 'var(--stone-text)' : 'var(--stone-border)',
      }}
    >
      <button
        ref={button}
        type="button"
        data-tip={label}
        aria-label={label}
        aria-pressed={active}
        onClick={() => button.current && onEdit(button.current, hex)}
        className="h-7 w-7"
        style={{ background: hex, borderRadius: 'var(--radius-pill)' }}
      />
    </span>
  )
}

/**
 * The device's own colour, wearing the wand (GlimStone's rule 44). It holds
 * nothing to edit, so a click only selects it.
 */
function SystemDisc({
  hex,
  name,
  tip,
  active,
  onSelect,
}: {
  hex: string
  name: string
  tip: string
  active: boolean
  onSelect: () => void
}) {
  return (
    <span
      className="inline-flex transition-transform hover:scale-110"
      style={{
        borderRadius: 'var(--radius-pill)',
        border: '2px solid',
        borderColor: active ? 'var(--stone-text)' : 'var(--stone-border)',
      }}
      onClick={onSelect}
    >
      <button
        type="button"
        data-tip={tip}
        aria-label={name}
        aria-pressed={active}
        className="inline-flex h-7 w-7 items-center justify-center"
        style={{ background: hex, color: contrastOn(hex), borderRadius: 'var(--radius-pill)' }}
      >
        <IconAccentSystem />
      </button>
    </span>
  )
}

/**
 * The accent row. One click selects a swatch and opens the picker on it: the
 * inner button opens the picker and the click bubbles to the wrapper, which
 * selects. Each swatch holds its own colour, so an edited one keeps it after
 * another is chosen.
 */
export function AccentSwatches({
  presets,
  slots,
  value,
  system,
  onChange,
  onSlots,
  disabled,
}: {
  presets: { name: string; hex: string }[]
  /** The colour each swatch holds, edited or not. */
  slots: string[]
  /** A hex, or SYSTEM_ACCENT while the device's colour is chosen. */
  value: string
  /** The device's colour, where it has one, which puts the wand swatch first. */
  system?: { hex: string; name: string; tip: string }
  onChange: (hex: string) => void
  onSlots: (next: string[]) => void
  /** Set while the rainbow is on, when the palette decides the colours. */
  disabled?: boolean
}) {
  // A value no swatch holds came from outside (an older setting), and belongs
  // to the swatch nearest to it. The system mode belongs to no preset, even
  // where the device has none and the default shows.
  const systemChosen = value === SYSTEM_ACCENT
  const same = slots.findIndex((hex) => hex.toUpperCase() === value.toUpperCase())
  const owner = systemChosen ? -1 : same >= 0 ? same : nearest(slots, value)
  const text = usePickerText()

  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${disabled ? 'pointer-events-none opacity-50' : ''}`}
    >
      {system && (
        <SystemDisc
          hex={system.hex}
          name={system.name}
          tip={system.tip}
          active={systemChosen}
          onSelect={() => onChange(SYSTEM_ACCENT)}
        />
      )}
      {slots.map((hex, i) => (
        <Disc
          key={i}
          hex={hex}
          // An edited swatch no longer shows its preset, so it is named by its hex.
          label={
            hex.toUpperCase() === presets[i]?.hex.toUpperCase() ? (presets[i]?.name ?? hex) : hex.toUpperCase()
          }
          active={i === owner}
          onSelect={() => onChange(hex)}
          onEdit={(anchor, current) =>
            openColorPickerPopover(
              anchor,
              current,
              (next) => {
                onSlots(slots.map((h, j) => (j === i ? next : h)))
                onChange(next)
              },
              { text },
            )
          }
        />
      ))}
    </div>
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

/**
 * Which preset a live colour belongs to, by squared distance in RGB. The
 * presets are widely separated hues, so a perceptual space would gain nothing.
 */
function nearest(presets: string[], value: string): number {
  const target = rgb(value)
  let best = 0
  let bestDistance = Number.POSITIVE_INFINITY
  presets.forEach((hex, i) => {
    const c = rgb(hex)
    const d = (c.r - target.r) ** 2 + (c.g - target.g) ** 2 + (c.b - target.b) ** 2
    if (d < bestDistance) {
      bestDistance = d
      best = i
    }
  })
  return best
}

function rgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const n = Number.parseInt(full, 16)
  if (Number.isNaN(n)) return { r: 0, g: 0, b: 0 }
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}
