import { useEffect } from 'react'

import { api } from './api'
import { onUpdateReady } from './desk'
import { useT } from './i18n'
import { shownVersion } from './infoTile'
import { useToast } from './toast'

/**
 * Says once that the desktop app has a newer version in place for its next
 * start, with the restart into it at hand. A minimised window says it when it
 * comes back rather than to nobody; while there is no window, the app keeps
 * the news for the next one.
 */
export function useUpdateReadyToast() {
  const { t } = useT()
  const push = useToast()
  useEffect(
    () =>
      onUpdateReady((version) => {
        const restart = () => void api.restart().catch((e: Error) => push(e.message, 'fail'))
        const show = () => push(t('update.ready', { version: shownVersion(version) }), 'success', { label: t('update.restartNow'), onClick: restart })
        if (!document.hidden) {
          show()
          return
        }
        const onVisible = () => {
          if (document.hidden) return
          document.removeEventListener('visibilitychange', onVisible)
          show()
        }
        document.addEventListener('visibilitychange', onVisible)
      }),
    [push, t],
  )
}
