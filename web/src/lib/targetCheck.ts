import type { TranslationKey } from './i18n.data'

/** Why a paired device answers through the relay while no route carries its files. */
export type RelayOnly = 'limit' | 'noRoute'

type Answer = { ok: boolean; unchecked?: boolean; relayOnly?: RelayOnly }

/**
 * What a target's check came to, in the words of its badge. A target that a
 * job reaches through its VPN is left unchecked while that VPN is off, since
 * a look nobody asked for brings no tunnel up and never goes past it. A paired
 * device that answers through the relay while its files find no route is not
 * called connected, since a run to it would fail on every file.
 */
export function checkWord(answer: Answer): TranslationKey {
  if (answer.ok) return answer.relayOnly ? 'targets.relayOnly' : 'targets.checkOk'
  return answer.unchecked ? 'targets.throughVpn' : 'targets.checkFailed'
}

/** The sentence under a paired device that is only on the relay. */
export function relayOnlyWhy(answer: Answer): TranslationKey | undefined {
  if (!answer.ok || !answer.relayOnly) return undefined
  return answer.relayOnly === 'limit' ? 'targets.relayOnlyLimit' : 'targets.relayOnlyNoRoute'
}
