import type { ReactNode } from 'react'

import { useT } from '../../lib/i18n'
import { useNarrow } from '../../lib/narrow'
import { useNavPins } from '../../lib/navPins'
import { PageTile } from './PageTile'
import { SharedFoldersHere, SharesCard } from './SharesCard'

/**
 * The sidebar switch for the Targets page, with the page under it until it is
 * pinned. The folders this instance shares stand among the targets, or in a
 * card of their own once the page is in the sidebar.
 */
export function TargetsTile({ page, shares }: { page: ReactNode; shares: boolean }) {
  const { t } = useT()
  const narrow = useNarrow()
  const pinned = useNavPins().targets
  return (
    <>
      <PageTile page="targets" name={t('nav.targets')}>
        {shares ? <SharedFoldersHere hueIndex={1}>{page}</SharedFoldersHere> : page}
      </PageTile>
      {shares && pinned && !narrow && <SharesCard hueIndex={1} />}
    </>
  )
}
