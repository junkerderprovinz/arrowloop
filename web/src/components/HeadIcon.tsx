import type { ReactNode } from 'react'

import { IconTipButton } from '../lib/glimstone/IconTipButton'

/**
 * The button at the start of a title row in a narrow window: its glyph alone,
 * without a ground, in a square a finger can hit.
 */
export function HeadIcon({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <IconTipButton
      tip={label}
      onClick={onClick}
      className="-ms-3 glim-btn-bare glim-press grid h-12 w-12 shrink-0 place-items-center rounded-control text-stone-text [&_svg]:h-6 [&_svg]:w-6"
    >
      {children}
    </IconTipButton>
  )
}
