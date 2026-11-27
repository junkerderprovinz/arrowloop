// How a job reads in a list: its one status and its latest runs. Shaped
// by what it reads rather than by the API types, so the phone, whose api.ts
// declares its own, can share it.

type ListedRun = { Err: string; Stopped?: boolean }

type ListedJob = {
  name: string
  running: boolean
  disabled: boolean
  /** Since when the job has waited for a drive or folder that is not there. */
  away?: string
  /** Its shared include lists are all empty, so it takes no files. */
  includesNothing?: boolean
  recent: (ListedRun & { Started: string })[]
}

/**
 * The one status a job's row shows, the loudest that applies. A job that ran
 * fine is `last`, which the row draws quietly as the time of that run, so a
 * held run, a conflict still waiting or a note must win over it: a warning is never rounded up to "synced".
 */
export type JobStatus = 'running' | 'held' | 'empty' | 'away' | 'failed' | 'conflict' | 'warned' | 'paused' | 'stopped' | 'never' | 'last'

/**
 * What waits on a person for one job outside its own runs. `notes` is a
 * finding about the job that does not hold it.
 */
export type JobWaits = { held: boolean; conflict: boolean; notes: boolean }

export function jobStatus(job: ListedJob, waits: JobWaits): JobStatus {
  if (job.running) return 'running'
  if (waits.held) return 'held'
  // A run of it syncs nothing and ends well, so it would look synced forever.
  if (job.includesNothing) return 'empty'
  // What a job is waiting for says more than how its last run ended. A job
  // somebody paused would not run with the drive back either.
  if (job.away && !job.disabled) return 'away'
  if (job.recent[0] && job.recent[0].Err !== '') return 'failed'
  if (waits.conflict) return 'conflict'
  if (waits.notes) return 'warned'
  // Pause stops the run as well, and the job being paused is the news.
  if (job.disabled) return 'paused'
  if (job.recent[0]?.Stopped) return 'stopped'
  if (job.recent.length === 0) return 'never'
  return 'last'
}

type DatedRun = { ID: number; Started: string; Finished: string }

/**
 * The newest `limit` runs across the jobs, newest first, from each job's own
 * recent runs. Another instance tells its runs only this way, so its latest
 * runs are gathered from its job list rather than asked for apart.
 */
export function latestRuns<R extends DatedRun>(jobs: { recent: R[] }[], limit: number): R[] {
  // Parsed, since a zone offset that changed with the season breaks a text order.
  const at = (r: R) => Date.parse(r.Finished || r.Started)
  return jobs
    .flatMap((j) => j.recent)
    .sort((a, b) => at(b) - at(a) || b.ID - a.ID)
    .slice(0, limit)
}
