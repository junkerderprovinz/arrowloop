import type { ReactNode } from 'react'

import { useT } from '../../lib/i18n'
import { PageTile } from './PageTile'

/** The sidebar switch for the Instances page, with the page under it until it is pinned. */
export function InstancesTile({ page }: { page: ReactNode }) {
  const { t } = useT()
  return (
    <PageTile page="instances" name={t('nav.instances')}>
      {page}
    </PageTile>
  )
}
