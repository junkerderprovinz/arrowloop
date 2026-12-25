import { SidebarCard } from '@glimstone/react/SidebarCard'
import type { ReactNode } from 'react'

import { useT } from '../../lib/i18n'
import { useNarrow } from '../../lib/narrow'
import { setNavPin, useNavPins, type NavPins } from '../../lib/navPins'
import { navigate } from '../../lib/router'

/**
 * The sidebar switch for a page of the settings, with the page under it until
 * it is pinned. A narrow window has no sidebar, so it shows the page alone.
 */
export function PageTile({ page, name, children }: { page: keyof NavPins; name: string; children: ReactNode }) {
  const { t } = useT()
  return (
    <SidebarCard
      checked={useNavPins()[page]}
      onChange={(on) => setNavPin(page, on)}
      name={name}
      onOpen={() => navigate(`/${page}`)}
      sidebar={!useNarrow()}
      hueIndex={0}
      text={{ title: t('targets.pageCard'), label: t('settings.showInSidebar'), open: t('settings.open') }}
    >
      {children}
    </SidebarCard>
  )
}
