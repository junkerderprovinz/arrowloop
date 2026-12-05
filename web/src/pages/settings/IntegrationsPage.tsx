import { useCallback, useEffect, useRef, useState } from 'react'

import { Stack } from '../../components/Shell'
import { api, type ConnectInfo } from '../../lib/api'
import { pairedWith, type FortressInfo } from '../../lib/fortress'
import { FortressSection } from './pairing/FortressSection'
import { VpnCard } from './VpnCard'

/**
 * Integrations holds what this engine is linked with beyond its own jobs: the
 * VPNs its jobs can go through, set up by picking a brand, and the fortress
 * with the household's other apps.
 */
export function IntegrationsPage() {
  return (
    <Stack>
      <VpnCard hueIndex={0} />
      <FortressCard hueStart={1} />
    </Stack>
  )
}

/**
 * The fortress with the group it takes along on joining. An engine that
 * cannot pair answers neither, and then the card stays away. The other apps
 * tell the engine nothing, so the card reads again when the window gets the
 * focus back.
 */
function FortressCard({ hueStart }: { hueStart: number }) {
  const [fortress, setFortress] = useState<FortressInfo | null>(null)
  const [group, setGroup] = useState<ConnectInfo | null>(null)
  // A read that was out while a join or a leave came back cannot put back the
  // fortress from before.
  const asked = useRef(0)

  const load = useCallback(() => {
    const read = ++asked.current
    Promise.all([api.fortress(), api.connect().catch(() => null)]).then(
      ([f, g]) => {
        if (read !== asked.current) return
        setFortress(f)
        setGroup(g)
      },
      () => read === asked.current && setFortress(null),
    )
  }, [])

  const take = useCallback((f: FortressInfo) => {
    asked.current++
    setFortress(f)
  }, [])

  useEffect(() => {
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  if (!fortress) return null
  return (
    <FortressSection
      fortress={fortress}
      pairedWith={group ? pairedWith(group) : []}
      hueStart={hueStart}
      onFortress={take}
      onRefresh={load}
    />
  )
}
