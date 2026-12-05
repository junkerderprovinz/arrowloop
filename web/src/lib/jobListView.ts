// The job list as somebody narrowed and sorted it: a filter by a text in the
// name and by colour, and an order other than the manual one. Shared with the
// phone, which imports it as it is.

import { JOB_COLORS, ownColor, type Arranged, type JobGroup } from './jobGroups'

/** The orders the list can stand in, the manual one first. */
export const JOB_SORTS = ['manual', 'lastRun', 'nextRun', 'created', 'name'] as const

export type JobSort = (typeof JOB_SORTS)[number]

/**
 * What the list shows: jobs and groups whose name holds `text`, and of the
 * colour `color`, which is empty for any, `none`, a palette name, a mixed
 * #rrggbb, or `own` for any mixed one.
 */
export interface JobFilter {
  text: string
  color: string
}

export const NO_FILTER: JobFilter = { text: '', color: '' }

/** What a job's place in a sorted list depends on, times in RFC 3339. */
export interface Facts {
  lastRun?: string | null
  nextRun?: string
  created?: string
  /** The job's own colour. */
  color?: string
}

/** How somebody set up the list, kept per browser and per phone. */
export interface ListLook {
  sort: JobSort
  filter: JobFilter
}

export const PLAIN_LOOK: ListLook = { sort: 'manual', filter: NO_FILTER }

/** The look stored as `raw`, with anything it does not know as the plain list. */
export function readLook(raw: string | null): ListLook {
  try {
    const got = JSON.parse(raw ?? 'null') as Partial<{ sort: unknown; filter: { text?: unknown; color?: unknown } }> | null
    const sort = JOB_SORTS.find((s) => s === got?.sort) ?? 'manual'
    const text = typeof got?.filter?.text === 'string' ? got.filter.text : ''
    const color = typeof got?.filter?.color === 'string' ? got.filter.color : ''
    return { sort, filter: { text, color } }
  } catch {
    return PLAIN_LOOK
  }
}

export function filtering(filter: JobFilter): boolean {
  return filter.text.trim() !== '' || filter.color !== ''
}

export function colorMatches(color: string | undefined, want: string): boolean {
  if (want === '') return true
  if (want === 'none') return !color
  if (want === 'own') return ownColor(color) !== undefined
  return (ownColor(color) ?? color) === want
}

/** The colours jobs and groups wear, the palette ones in its order and mixed ones after them. */
export function colorsInUse(colors: readonly (string | undefined)[]): string[] {
  const worn = new Set(colors.map((c) => ownColor(c) ?? c))
  return [...JOB_COLORS.filter((c) => worn.has(c)), ...[...worn].flatMap((c) => ownColor(c) ?? []).sort()]
}

/** Whether a job or a group of this name and colour passes the filter. */
export function passes(name: string, color: string | undefined, filter: JobFilter, lang: string): boolean {
  const want = filter.text.trim().toLocaleLowerCase(lang)
  return (want === '' || name.toLocaleLowerCase(lang).includes(want)) && colorMatches(color, filter.color)
}

const time = (s: string | null | undefined) => {
  const at = s ? Date.parse(s) : NaN
  return Number.isNaN(at) ? undefined : at
}

/**
 * The names in the order `sort` asks for. A job the key says nothing about,
 * such as one that never ran, goes last, and ties keep the manual order.
 */
export function sortedNames(names: readonly string[], facts: ReadonlyMap<string, Facts>, sort: JobSort, lang: string): string[] {
  if (sort === 'manual') return [...names]
  if (sort === 'name') return [...names].sort((a, b) => a.localeCompare(b, lang, { sensitivity: 'base', numeric: true }))
  // Latest first for what happened, soonest first for what comes.
  const key = (name: string) => {
    const f = facts.get(name)
    const at = time(sort === 'lastRun' ? f?.lastRun : sort === 'nextRun' ? f?.nextRun : f?.created)
    return at === undefined ? undefined : sort === 'nextRun' ? at : -at
  }
  return [...names].sort((a, b) => {
    const ka = key(a)
    const kb = key(b)
    if (ka === undefined || kb === undefined) return ka === kb ? 0 : ka === undefined ? 1 : -1
    return ka - kb
  })
}

/**
 * The arranged list as it shows. A group whose own name and colour match
 * shows with all its jobs, any other only with the jobs that match, a job
 * without a colour taking its group's. The jobs are sorted inside each group,
 * and the groups keep their own order, except by name, where they go from A
 * to Z as well, since none of the other keys says anything about a group.
 */
export function listShown<G extends JobGroup>(
  arranged: Arranged<G>,
  facts: ReadonlyMap<string, Facts>,
  filter: JobFilter,
  sort: JobSort,
  lang: string,
): Arranged<G> {
  const on = filtering(filter)
  const matches = (name: string, color: string | undefined) => !on || passes(name, color, filter, lang)
  const jobMatches = (job: string, group?: G) => matches(job, facts.get(job)?.color ?? group?.color)
  const groups = arranged.groups.flatMap(({ group, jobs }) => {
    const shown = matches(group.name, group.color) ? jobs : jobs.filter((job) => jobMatches(job, group))
    return !on || shown.length > 0 || matches(group.name, group.color) ? [{ group, jobs: sortedNames(shown, facts, sort, lang) }] : []
  })
  return {
    loose: sortedNames(
      arranged.loose.filter((job) => jobMatches(job)),
      facts,
      sort,
      lang,
    ),
    groups: sort === 'name' ? groups.sort((a, b) => a.group.name.localeCompare(b.group.name, lang, { sensitivity: 'base', numeric: true })) : groups,
  }
}
