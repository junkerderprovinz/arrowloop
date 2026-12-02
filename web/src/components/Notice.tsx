import type { ReactNode } from 'react'

import { IconClose } from './glyphs'
import { useT } from '../lib/i18n'
import { closeNotice, useNoticeClosed } from '../lib/notice'

/** A note inside a card that somebody reads once and may then close. Closed, it stays away in this browser under its key. */
export function Notice({ id, action, children }: { id: string; action?: ReactNode; children: ReactNode }) {
  const { t } = useT()
  const closed = useNoticeClosed(id)
  if (closed) return null
  return (
    <div role="note" className="flex items-start gap-2 rounded-card bg-statusWarnBgSoft px-3 py-2.5 text-body leading-relaxed text-stone-text">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <p className="wrap-break-word">{children}</p>
        {action}
      </div>
      <button type="button" onClick={() => closeNotice(id)} aria-label={t('common.close')} className="glim-btn-bare glim-notice-dismiss">
        <IconClose />
      </button>
    </div>
  )
}
