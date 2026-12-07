// Job groups as every list draws them: the jobs without a group first, then
// each group with its jobs, all in the engine's job order. GlimStone's
// groupRows, moveRows and dropRows lay them out and place them after a move.
// Shared with the phone, which imports it as it is, so it imports no package.

import type { JobStatus } from './jobList'

/** The colours a job or a group can take, in the order of the row palette. */
export const JOB_COLORS = ['red', 'orange', 'sunflower', 'green', 'teal', 'blue', 'purple', 'magenta'] as const

export type JobColor = (typeof JOB_COLORS)[number]

export interface JobGroup {
  id: string
  name: string
  color?: string
}

export interface Arranged<G extends JobGroup = JobGroup> {
  /** The jobs in no group, or in one that has been deleted. */
  loose: string[]
  groups: { group: G; jobs: string[] }[]
}

/** The place of a colour in the row palette, or undefined for none. */
export function hueOf(color: string | undefined): number | undefined {
  const at = JOB_COLORS.indexOf(color as JobColor)
  return at < 0 ? undefined : at
}

/** A colour somebody mixed outside the palette, as #rrggbb in lower case, or undefined. */
export function ownColor(color: string | undefined): string | undefined {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : undefined
}

export function arrange<G extends JobGroup>(jobs: readonly { name: string; group?: string }[], groups: readonly G[]): Arranged<G> {
  const known = new Set(groups.map((g) => g.id))
  return {
    loose: jobs.filter((j) => !j.group || !known.has(j.group)).map((j) => j.name),
    groups: groups.map((group) => ({ group, jobs: jobs.filter((j) => j.group === group.id).map((j) => j.name) })),
  }
}

/** The jobs of an arranged list as GlimStone's list items, each with its group. */
export function arrangedItems(arranged: Arranged): { id: string; group?: string }[] {
  return [
    ...arranged.loose.map((id) => ({ id })),
    ...arranged.groups.flatMap(({ group, jobs }) => jobs.map((id) => ({ id, group: group.id }))),
  ]
}

const HEADING = 'group:'

/** Whether a drag id is a group's heading, and whose. */
export function headingOf(id: string): string | undefined {
  return id.startsWith(HEADING) ? id.slice(HEADING.length) : undefined
}

/** The drag id of a row of the grouped list: the job's name, or the group's heading. */
export function rowId(row: { kind: 'head'; group: string } | { kind: 'item'; id: string }): string {
  return row.kind === 'head' ? HEADING + row.group : row.id
}

/** The groups with one moved a place up or down, past its neighbour. */
export function moveGroup<G extends JobGroup>(groups: readonly G[], id: string, by: -1 | 1): G[] {
  const from = groups.findIndex((g) => g.id === id)
  const to = from + by
  if (from < 0 || to < 0 || to >= groups.length) return [...groups]
  const next = [...groups]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/**
 * How a job counts in its group's heading line: failed while it failed or
 * waits on somebody, fine once it last ran well.
 */
export function itemState(status: JobStatus): 'running' | 'failed' | 'fine' | 'idle' {
  if (status === 'running') return 'running'
  if (status === 'failed' || status === 'held' || status === 'conflict') return 'failed'
  return status === 'last' ? 'fine' : 'idle'
}
