// Job groups as every list draws them: the jobs without a group first, then
// each group with its jobs, all in the engine's job order. Shared with the
// phone, which imports it as it is.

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

export function arrange<G extends JobGroup>(jobs: readonly { name: string; group?: string }[], groups: readonly G[]): Arranged<G> {
  const known = new Set(groups.map((g) => g.id))
  return {
    loose: jobs.filter((j) => !j.group || !known.has(j.group)).map((j) => j.name),
    groups: groups.map((group) => ({ group, jobs: jobs.filter((j) => j.group === group.id).map((j) => j.name) })),
  }
}

const HEADING = 'group:'

/** Whether a drag id is a group's heading, and whose. */
export function headingOf(id: string): string | undefined {
  return id.startsWith(HEADING) ? id.slice(HEADING.length) : undefined
}

/**
 * The ids a drag moves among, in the order they stand: the job names, and a
 * heading per group. A folded group shows its heading alone.
 */
export function dragIds(arranged: Arranged, folded: ReadonlySet<string>): string[] {
  return [
    ...arranged.loose,
    ...arranged.groups.flatMap(({ group, jobs }) => [HEADING + group.id, ...(folded.has(group.id) ? [] : jobs)]),
  ]
}

/**
 * Where every job goes after a drop: under the heading it stands below, or in
 * no group above the first one. A folded group keeps its jobs.
 */
export function placedFrom(ids: readonly string[], arranged: Arranged, folded: ReadonlySet<string>): { job: string; group: string }[] {
  const placed: { job: string; group: string }[] = []
  let group = ''
  for (const id of ids) {
    const heading = headingOf(id)
    if (heading === undefined) {
      placed.push({ job: id, group })
      continue
    }
    group = heading
    if (folded.has(heading)) {
      const jobs = arranged.groups.find((g) => g.group.id === heading)?.jobs ?? []
      placed.push(...jobs.map((job) => ({ job, group })))
    }
  }
  return placed
}

/**
 * What a group's heading says of its jobs: running while one runs, failed
 * while one failed or waits on somebody, and how many of them last ran well.
 */
export function groupState(statuses: readonly string[]): { state: 'running' | 'failed' | 'fine' | 'empty'; fine: number; total: number } {
  const fine = statuses.filter((s) => s === 'last').length
  const total = statuses.length
  if (total === 0) return { state: 'empty', fine, total }
  if (statuses.includes('running')) return { state: 'running', fine, total }
  if (statuses.some((s) => s === 'failed' || s === 'held' || s === 'conflict')) return { state: 'failed', fine, total }
  return { state: 'fine', fine, total }
}
