import { componentText } from '@glimstone/core'
import { IconButton } from '@glimstone/react/IconButton'
import { PageHead } from '@glimstone/react/PageHead'
import { useEffect, useRef } from 'react'

import { useT } from '../lib/i18n'
import { barDestinations, destinations, type NavExtras } from '../lib/navModel'
import { navigate } from '../lib/router'
import { signOutHere } from '../lib/signIn'
import { IconGear, IconSignOut } from './glyphs'
import { LOGO_GOLD, LogoMark } from './LogoMark'

/**
 * The title row of a narrow window, as the phone app has it. A place of the
 * bar carries the mark, its name and the gear that opens the settings. The
 * settings and the places they start with carry the way back instead. A page
 * with a head of its own gets no row.
 */
export function TopBar({ extras, pathname, signOut }: { extras: NavExtras; pathname: string; signOut: boolean }) {
  const { t, lang } = useT()
  const onBar = barDestinations(extras).some((d) => d.to === pathname)
  const settings = pathname === '/settings'
  const place = destinations(extras).find((d) => d.to === pathname)

  // The last place of the bar is where the settings lead back to. The other
  // pages lead back to whichever of the two they were opened from.
  const lastPlace = useRef(barDestinations(extras)[0].to)
  const opener = useRef('/settings')
  useEffect(() => {
    if (onBar) lastPlace.current = pathname
    if (onBar || settings) opener.current = pathname
  }, [onBar, settings, pathname])

  if (!place) return null
  return (
    <div className="mb-[var(--page-gutter)] shrink-0">
      <PageHead
        title={t(place.labelKey)}
        logo={onBar ? <LogoMark size={36} style={{ color: LOGO_GOLD }} /> : undefined}
        onBack={onBar ? undefined : () => navigate(settings ? lastPlace.current : opener.current)}
        onSettings={onBar ? () => navigate('/settings') : undefined}
        settingsGlyph={<IconGear />}
        settingsAttrs={{ 'data-new-way': 'settings' }}
        sidebar={false}
        text={componentText(lang).pageHead}
      >
        {settings && signOut && <IconButton tip={t('login.logout')} glyph={<IconSignOut />} onClick={signOutHere} />}
      </PageHead>
    </div>
  )
}
