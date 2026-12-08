// The shared folders of this instance and the paired-device target that
// reaches another instance's, for the web interface and the phone app alike,
// which cannot import api.ts.

import type { Translate, TranslationKey } from './i18n.data'

/** A folder this instance shares with its group (internal/shares). */
export type SharedFolder = { id: string; name?: string; path: string; write?: boolean }

/** A share as another instance lists it, without where it lives. */
export type Shared = { id: string; name?: string; write?: boolean }

const ID_LENGTH = 8

/**
 * A fresh id for a new share. The id names it in the targets of the other
 * devices, so it stays when the share is renamed.
 */
export function newShareId(taken: string[], random: () => number = Math.random): string {
  for (;;) {
    let id = ''
    while (id.length < ID_LENGTH) id += Math.floor(random() * 36).toString(36)
    if (!taken.includes(id)) return id
  }
}

/** The list with share added at its end, or put in the place of the one with its id. */
export function withShare(list: SharedFolder[], share: SharedFolder): SharedFolder[] {
  return list.some((s) => s.id === share.id) ? list.map((s) => (s.id === share.id ? share : s)) : [...list, share]
}

export function withoutShare(list: SharedFolder[], id: string): SharedFolder[] {
  return list.filter((s) => s.id !== id)
}

export type PairedDevice = { id: string; name: string; away: boolean }

/** The approved instances of the group, reachable or away, by name. */
export function pairedDevices(
  group: { members: { id: string; name: string; approved: boolean }[]; away: { id: string; name: string }[] } | null,
): PairedDevice[] {
  if (!group) return []
  return [
    ...group.members.filter((m) => m.approved).map((m) => ({ id: m.id, name: m.name, away: false })),
    ...group.away.map((m) => ({ id: m.id, name: m.name, away: true })),
  ].sort((a, b) => a.name.localeCompare(b.name))
}

export function shareName(share: Pick<Shared, 'id' | 'name'>): string {
  return share.name || share.id
}

/** A share as the target form offers it, marked when it may only be read. */
export function shareChoice(share: Shared, t: Translate): string {
  return share.write ? shareName(share) : t('targets.peer.readOnly', { name: shareName(share) })
}

/**
 * Whether e is another instance's answer for an address its group does not
 * serve, which is how a version from before that address answers it.
 */
export function olderInstance(e: unknown): boolean {
  return e instanceof Error && e.message.startsWith('no such address for the group')
}

/** Why a device's folders could not be listed, as the target form says it. */
export function unlisted(e: unknown): TranslationKey {
  return olderInstance(e) ? 'targets.peer.older' : 'targets.peer.unreachable'
}
