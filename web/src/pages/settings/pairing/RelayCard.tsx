import { relayFormOf, relayHost, relayModeOf, type RelayCardText, type RelayForm } from '@glimstone/core'
import { relayCardText } from '@glimstone/core/relayCardTexts'
import { RelayCard as GlimRelayCard } from '@glimstone/react/RelayCard'
import { useEffect, useMemo, useRef, useState } from 'react'

import { api, type ConnectInfo, type RelayConfig, type RelayMode } from '../../../lib/api'
import { useT } from '../../../lib/i18n'
import { refusalText, type PairStage } from '../../../lib/pairing'
import { useToast } from '../../../lib/toast'
import logo from '../../../../public/favicon.svg?raw'

/** How long typing has to pause before the address is saved. */
const SETTLE_MS = 800

/** The logo the route picture draws for both instances. */
const MARK = `data:image/svg+xml,${encodeURIComponent(logo)}`

/**
 * Which relay carries the group: the project's, one of the owner's own, an
 * ArrowLoop of the group that serves one, or none. GlimStone's card draws it;
 * this keeps the setting and saves every control on its own.
 */
export function RelayCard({ group, relay, stage, hueIndex, onRelay, onRefresh }: {
  group: ConnectInfo
  relay: RelayConfig
  stage: PairStage
  hueIndex: number
  onRelay: (r: RelayConfig) => void
  onRefresh: () => void
}) {
  const { t, lang } = useT()
  const push = useToast()
  const [mode, setMode] = useState<RelayMode>(relay.mode)
  // Which of the two own routes was picked here. The engine stores one mode
  // for both, so without a pick the switch and the address decide.
  const [picked, setPicked] = useState<'own' | 'instance' | null>(null)
  const [address, setAddress] = useState(relay.relayUrl)
  const [addressError, setAddressError] = useState<string | undefined>()
  const typing = useRef(false)
  // Counts keystrokes, so only the save of the last one ends the typing.
  const edits = useRef(0)
  const timer = useRef<number | undefined>(undefined)

  // The page reads the relay again whenever the group changes, which must not undo what is being typed or picked.
  useEffect(() => {
    if (!typing.current) setAddress(relay.relayUrl)
  }, [relay.relayUrl])
  useEffect(() => setMode(relay.mode), [relay.mode])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  // ArrowLoop's own words, which the phone and the settings search share and
  // which translate "relay" where GlimStone's tables keep the English word.
  const text = useMemo(
    (): RelayCardText => ({
      title: t('relay.title'),
      hint: t('relay.hint'),
      project: t('relay.project'),
      own: t('relay.own'),
      instance: t('relay.instanceName'),
      off: t('relay.off'),
      projectSentence: t('relay.projectSentence'),
      projectLimits: t('relay.projectLimit'),
      ownSentence: t('relay.ownSentence'),
      instanceSentence: t('relay.instanceSub'),
      offSentence: t('relay.offSentence'),
      needLabel: t('relay.needLabel'),
      projectNeed: t('relay.projectNeed'),
      ownNeed: t('relay.ownNeed'),
      instanceNeed: t('relay.instanceNeed'),
      offNeed: t('relay.offNeed'),
      address: t('relay.address'),
      plaintextWarning: t('relay.plaintextWarning'),
      serve: t('relay.serve'),
      serveHint: t('relay.serveHint'),
      serveClients: t('relay.serveClients'),
      instanceCert: t('relay.instanceCert'),
      instanceCertTip: t('relay.instanceCertTip'),
      e2e: t('relay.e2e'),
      e2eTip: t('relay.e2eTip'),
      connected: t('relay.connected'),
      notConnected: t('relay.notConnected'),
      noGroup: t('relay.noGroup'),
      usedToday: t('relay.usedToday'),
      seesTitle: t('relay.seesTitle'),
      seesLabel: t('relay.seesLabel'),
      sees: t('relay.sees'),
      notSeesLabel: t('relay.notSeesLabel'),
      notSees: t('relay.notSees'),
      close: t('common.close'),
      checkTitle: t('pairing.relayCheckOpen'),
      checkLead: t('pairing.relayCheckLead'),
      checkProject: t('pairing.relayCheckProject'),
      checkOwn: t('pairing.relayCheckOwn'),
      checkFilter: t('pairing.relayCheckFilter'),
      checkAgain: t('pairing.checkAgain'),
      yourNetwork: t('relay.diagramYourNetwork'),
      otherNetwork: t('relay.diagramOtherNetwork'),
      relay: t('relay.diagramRelay'),
      picRelay: t('relay.pic.relay'),
      picInstance: t('relay.pic.instance'),
      picOff: t('relay.pic.off'),
      selfHosted: t('relay.pic.selfHosted'),
      runOwn: relayCardText(lang).runOwn,
      copy: t('common.copy'),
      copied: t('common.copied'),
    }),
    [t, lang],
  )

  function save(change: { mode?: RelayMode; serve?: boolean }, undo: () => void) {
    api
      .saveRelay(change)
      .then(onRelay)
      .catch((e: unknown) => {
        undo()
        push(refusalText(t, e), 'fail')
      })
  }

  const form: RelayForm = mode !== 'own' ? mode : (picked ?? relayFormOf({ ...relay, mode, relayUrl: address }))

  // Leaving the route on which this instance serves also stops it serving,
  // so no relay runs here that the card does not show.
  function pick(next: RelayForm) {
    const before = { mode, picked }
    const change: { mode?: RelayMode; serve?: boolean } = {}
    if (relayModeOf(next) !== mode) change.mode = relayModeOf(next)
    if (next !== 'instance' && relay.serve) change.serve = false
    setMode(relayModeOf(next))
    setPicked(next === 'own' || next === 'instance' ? next : null)
    if (Object.keys(change).length > 0) {
      save(change, () => {
        setMode(before.mode)
        setPicked(before.picked)
      })
    }
  }

  function type(next: string) {
    const edit = ++edits.current
    typing.current = true
    setAddress(next)
    setAddressError(undefined)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      api
        .saveRelay({ relayUrl: next })
        .then(onRelay)
        .catch((e: unknown) => setAddressError(refusalText(t, e)))
        .finally(() => {
          if (edit === edits.current) typing.current = false
        })
    }, SETTLE_MS)
  }

  return (
    <GlimRelayCard
      text={text}
      app="ArrowLoop"
      mark={MARK}
      lang={lang}
      form={form}
      projectHost={relayHost(relay.projectRelayUrl)}
      address={address}
      addressError={addressError}
      connected={relay.connected}
      grouped={group.active}
      paired={stage !== 'unpaired'}
      usage={relay.usage}
      canServe={relay.canServe}
      serving={relay.serve}
      serveClients={relay.serveClients}
      onPick={pick}
      onAddress={type}
      onServe={(serve) => save({ serve }, () => {})}
      onRefresh={onRefresh}
      hueIndex={hueIndex}
    />
  )
}
