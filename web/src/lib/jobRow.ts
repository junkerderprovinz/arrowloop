import type { ListRowStatus, MenuEntry as GlimMenuEntry } from '@glimstone/core'

import type { MenuEntry } from '../components/Menu'
import type { Direction } from './api'
import type { JobStatus } from './jobList'

const ARROW: Record<Direction, string> = { both: '⇄', leftToRight: '→', rightToLeft: '←' }

/**
 * What a job joins, as text for a row's quiet line. The whole line is set
 * left to right and each side isolated, so in a right-to-left language the
 * arrow still points the way its name says and a side in either script reads
 * on its own.
 */
export function wayLine(left: string, direction: Direction, right: string): string {
  return `⁦⁨${left}⁩ ${ARROW[direction]} ⁨${right}⁩⁩`
}

/**
 * How the last run went, as the row's status: the green dot and its time, or
 * the failure mark and its word. Every other state is drawn by its badge,
 * which can lead to where it is answered.
 */
export function rowStatus(status: JobStatus, when: string, failed: string): ListRowStatus | undefined {
  if (status === 'last') return { tone: 'ok', label: when }
  if (status === 'failed') return { tone: 'fail', label: failed }
  return undefined
}

/** The app's menu entries as a GlimStone row menu takes them, each with the glyph its key picks. */
export function rowMenu<G>(entries: MenuEntry[], glyph: (key: string) => G): GlimMenuEntry<G>[] {
  return entries.map((entry) =>
    entry === '-' ? entry : { label: entry.label, glyph: glyph(entry.labelKey), onSelect: entry.onSelect, disabled: entry.disabled },
  )
}
