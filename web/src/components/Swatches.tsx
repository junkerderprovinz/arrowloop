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
  /** Opens the picker on the swatch. A preset has none, since nobody paints over it. */
  onEdit?: (anchor: HTMLButtonElement, hex: string) => void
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
        onClick={() => button.current && onEdit?.(button.current, hex)}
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
 * The accent row, as GlimStone's AccentChoice draws it: the device's own
 * colour behind the wand where it gives one, the presets as fixed examples
 * that a click chooses, and last a swatch of one's own that opens the picker.
 * Presets stay fixed, so Blue is the same blue on every device.
 */
export function AccentSwatches({
  presets,
  value,
  system,
  text,
  onChange,
  disabled,
}: {
  presets: { name: string; hex: string }[]
  /** A hex, or SYSTEM_ACCENT while the device's colour is chosen. */
  value: string
  /** The device's colour, where it has one, which puts the wand swatch first. */
  system?: { hex: string; name: string; tip: string }
  /** GlimStone's words for the own swatch, in the reader's language. */
  text: { own: string; ownHint: string }
  onChange: (hex: string) => void
  /** Set while the rainbow is on, when the palette decides the colours. */
  disabled?: boolean
}) {
  const systemChosen = value === SYSTEM_ACCENT
  const preset = systemChosen ? -1 : presets.findIndex((p) => p.hex.toUpperCase() === value.toUpperCase())
  const mixed = systemChosen || preset >= 0 ? undefined : value
  const picker = usePickerText()
  const own = useRef<HTMLButtonElement>(null)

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
      {presets.map((p, i) => (
        <Disc key={p.hex} hex={p.hex} label={p.name} active={i === preset} onSelect={() => onChange(p.hex)} />
      ))}
      <span
        className="inline-flex transition-transform hover:scale-110"
        style={{
          borderRadius: 'var(--radius-pill)',
          border: '2px solid',
          borderColor: mixed ? 'var(--stone-text)' : 'var(--stone-border)',
        }}
      >
        {/* Wears the rainbow's colours until a colour is mixed, then that one. */}
        <button
          ref={own}
          type="button"
          data-tip={mixed ? mixed.toUpperCase() : text.ownHint}
          aria-label={mixed ? mixed.toUpperCase() : text.own}
          aria-pressed={!!mixed}
          onClick={() =>
            own.current &&
            openColorPickerPopover(own.current, mixed ?? (systemChosen ? (system?.hex ?? presets[0]!.hex) : value), onChange, {
              text: picker,
            })
          }
          className="h-7 w-7"
          style={{
            background:
              mixed ??
              'conic-gradient(var(--rb-0), var(--rb-1), var(--rb-2), var(--rb-3), var(--rb-4), var(--rb-5), var(--rb-6), var(--rb-7), var(--rb-0))',
            borderRadius: 'var(--radius-pill)',
          }}
        />
      </span>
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
