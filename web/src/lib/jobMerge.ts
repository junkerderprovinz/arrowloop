import type { RawJob } from './api'

// A file from before ids names its jobs only by name.
const keyOf = (job: RawJob) => job.id ?? `name:${job.name ?? ''}`

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The job list to write when a page turned `base` into `mine` while the file
 * went on to `file`. A field changed on the page wins; every other field, and
 * every job added elsewhere, comes from the file as it stands. A job removed
 * elsewhere stays removed unless the page changed it.
 */
export function mergeJobs(base: RawJob[], mine: RawJob[], file: RawJob[]): RawJob[] {
  const before = new Map(base.map((j) => [keyOf(j), j]))
  const now = new Map(file.map((j) => [keyOf(j), j]))
  const out: RawJob[] = []
  for (const job of mine) {
    const was = before.get(keyOf(job))
    const there = now.get(keyOf(job))
    if (!was) out.push(job)
    else if (!there) {
      if (!same(was, job)) out.push(job)
    } else out.push(mergeFields(was, job, there))
  }
  const known = new Set([...before.keys(), ...mine.map(keyOf)])
  return [...out, ...file.filter((j) => !known.has(keyOf(j)))]
}

function mergeFields(was: RawJob, mine: RawJob, there: RawJob): RawJob {
  const [w, m, t] = [was, mine, there] as Record<string, unknown>[]
  const out: Record<string, unknown> = {}
  for (const key of new Set([...Object.keys(t), ...Object.keys(m)])) {
    const value = same(m[key], w[key]) ? t[key] : m[key]
    if (value !== undefined) out[key] = value
  }
  return out as RawJob
}
