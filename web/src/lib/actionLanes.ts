import { kindKey } from './actionWay.ts'

type Side = 'left' | 'right'
type Planned = {
  kind: string
  from?: string
  to?: string
  side?: string
  reason?: { code: string; vars?: Record<string, string> }
  left?: unknown
  right?: unknown
}

/** What happened to a file on one side since both sides last agreed. */
export type Mark = 'new' | 'changed' | 'deleted' | 'renamed'

/** What the run is about to do to the file on the side the arrow points at. */
export type Due = 'copy' | 'update' | 'delete' | 'rename' | 'move' | 'restore' | 'trash'

/** The way a change goes between the two columns, or a conflict nobody has decided. */
export type Arrow = 'toRight' | 'toLeft' | 'conflict'

export type Lanes = { left?: Mark; right?: Mark; arrow: Arrow; due?: Due }

const marks: Record<string, Mark> = {
  newOnSide: 'new',
  changedOnSide: 'changed',
  deletedOnSide: 'deleted',
  renamedOnSide: 'renamed',
  dirNewOnSide: 'new',
  dirRemovedOnSide: 'deleted',
}

const other = (s: string): Side => (s === 'left' ? 'right' : 'left')
const toward = (s?: string): Arrow => (s === 'left' ? 'toLeft' : 'toRight')

/**
 * A planned change as two columns, one per side, with the arrow between them,
 * the way a two-way sync tool lays out its review. The marks come from the
 * engine's reason, so a side the reason says nothing about has none.
 */
export function actionLanes(action: Planned): Lanes {
  const lanes: Lanes = { arrow: arrowOf(action) }
  const due = dueOf(action)
  if (due) lanes.due = due
  const code = action.reason?.code ?? ''
  const side = action.reason?.vars?.side
  if (code === 'changedBoth') {
    lanes.left = lanes.right = 'changed'
  } else if (code === 'appearedDiffer') {
    lanes.left = lanes.right = 'new'
  } else if (code === 'restoredOnSide' && side) {
    lanes[side as Side] = 'changed'
    lanes[other(side)] = 'deleted'
  } else if (marks[code] && side) {
    lanes[side as Side] = marks[code]
  }
  return lanes
}

/** What the run does to the file where it writes, which a conflict leaves open. */
export function dueOf(action: Planned): Due | undefined {
  switch (action.kind) {
    case 'conflict':
      return undefined
    case 'delete':
    case 'trash':
    case 'rmdir':
      return 'delete'
    case 'move':
      return kindKey(action) === 'kind.rename' ? 'rename' : 'move'
    case 'relocate':
      return 'move'
  }
  if (action.reason?.code === 'restoredOnSide') return 'restore'
  const to = action.to === 'left' || action.to === 'right' ? action.to : undefined
  return to && action[to] ? 'update' : 'copy'
}

function arrowOf(action: Planned): Arrow {
  switch (action.kind) {
    case 'conflict':
      return 'conflict'
    case 'copy':
    case 'relocate':
      return toward(action.to)
    case 'move':
      return toward(action.side)
    default:
      return toward(action.to)
  }
}

/** The words for the marks, as keys both apps translate. */
export const markKey = {
  new: 'lane.new',
  changed: 'lane.changed',
  deleted: 'lane.deleted',
  renamed: 'lane.renamed',
} as const

/** The words for what the run does, for the column of the side it does it on. */
export const dueKey = {
  copy: 'lane.due.copy',
  update: 'lane.due.update',
  delete: 'lane.due.delete',
  rename: 'lane.due.rename',
  move: 'lane.due.move',
  restore: 'lane.due.restore',
  trash: 'lane.due.trash',
} as const

/** The same words where no column says which side is meant, so they name it. */
export const dueOnSideKey = {
  copy: 'preview.due.copied',
  update: 'preview.due.updated',
  delete: 'preview.due.deleted',
  rename: 'preview.due.renamed',
  move: 'preview.due.moved',
  restore: 'preview.due.restored',
  trash: 'preview.due.trashed',
} as const

export type LaneKey = (typeof markKey)[Mark]

/** The side the run changes, none while a conflict is open. */
export function dueSide(lanes: Lanes): Side | undefined {
  if (!lanes.due || lanes.arrow === 'conflict') return undefined
  return lanes.arrow === 'toLeft' ? 'left' : 'right'
}

/** Whether the run takes the file away, which the preview says in the fail colour. */
export const takesAway = (due?: Due) => due === 'delete' || due === 'trash'

export const arrowGlyph: Record<Arrow, string> = { toRight: '→', toLeft: '←', conflict: '?' }

/**
 * The two columns folded into one line for a screen reader: the sides keep
 * their places and what happened there sits beside each.
 */
export function laneLine(lanes: Lanes, side: (s: Side) => string, word: (key: LaneKey) => string): string {
  const named = (s: Side) => {
    const mark = lanes[s]
    return mark ? `${side(s)} (${word(markKey[mark])})` : side(s)
  }
  return `${named('left')} ${arrowGlyph[lanes.arrow]} ${named('right')}`
}
