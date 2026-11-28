import type { ReactNode } from 'react'

import { InfoBubble } from '../lib/glimstone/InfoBubble'

/** One setting on a line, its name at the start and its control at the end. */
export function SettingRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
      {/* Not a flex box, so a label that wraps keeps its (i) after its last word. */}
      <span data-glim-label={label} className="min-w-0 flex-[1_1_12.5rem] text-body text-stone-text">
        {label}
        {hint && (
          <span className="ms-1.5 inline-flex align-middle">
            <InfoBubble tip={hint} />
          </span>
        )}
      </span>
      <div className="flex min-w-0 max-w-full">{children}</div>
    </div>
  )
}
