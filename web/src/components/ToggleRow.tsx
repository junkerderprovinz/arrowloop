import type { CSSProperties } from 'react'

import { hueVars } from '../lib/appearance'
import { Toggle } from '../lib/glimstone/Toggle'
import { FieldRow } from './Field'
import { useRainbow } from './Shell'

/** A switch at the end of its row, which a press anywhere on the row flips. */
export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
  resting,
  refused,
  hueIndex,
}: {
  label: string
  /** One line on what the switch does, in the bubble beside its name. */
  hint?: string
  checked: boolean
  onChange: (next: boolean) => void
  /** For a switch whose effect depends on another one being on. */
  disabled?: boolean
  /** For a switch that has no effect right now but keeps its state for when it does. */
  resting?: boolean
  /** Why the switch cannot be flipped right now; see GlimStone's Toggle. */
  refused?: string
  /**
   * The row's own palette position. It sits on the row because `.glim-hue`
   * rebinds the accent for the fill and the focus ring together.
   */
  hueIndex?: number
}) {
  useRainbow()
  const hued = hueIndex !== undefined
  return (
    <FieldRow
      label={label}
      hint={hint}
      off={disabled || resting || !!refused}
      className={hued ? 'glim-hue' : undefined}
      style={hued ? (hueVars(hueIndex) as CSSProperties) : undefined}
    >
      {/* The row draws the name, so the control must not draw it again. */}
      <Toggle checked={checked} onChange={onChange} label={label} hideLabel disabled={disabled} refused={refused} />
    </FieldRow>
  )
}
