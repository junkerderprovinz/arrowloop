import { reconnectForWritten } from './reconnect.data.ts'

/** The part of a job that says which networks its timed runs use and how long a run waits for one it lost. */
export interface JobNetwork {
  noMobile?: boolean
  noRoaming?: boolean
  wifis?: string[]
  reconnectFor?: string
}

/** The job as its file keeps it, where a setting that limits nothing is left out. */
export function networkWritten<J extends JobNetwork>(job: J): J {
  return {
    ...job,
    noMobile: job.noMobile || undefined,
    noRoaming: job.noRoaming || undefined,
    wifis: job.wifis?.length ? job.wifis : undefined,
    reconnectFor: reconnectForWritten(job.reconnectFor ?? ''),
  }
}

/** A list of wifi names with one more, as the engine keeps it: trimmed, once each, in the order added. */
export function withWifi(names: readonly string[], typed: string): string[] {
  const name = typed.trim()
  return name === '' || names.includes(name) ? [...names] : [...names, name]
}

/**
 * The limits every one of the jobs has. A new job starts with them, so somebody
 * whose jobs all stay off mobile data gets none that uses it unnoticed.
 */
export function sharedLimits(jobs: readonly JobNetwork[]): Pick<JobNetwork, 'noMobile' | 'noRoaming'> {
  if (jobs.length === 0) return {}
  return {
    ...(jobs.every((j) => j.noMobile) && { noMobile: true }),
    ...(jobs.every((j) => j.noRoaming) && { noRoaming: true }),
  }
}

/** Whether a job says anything itself about the networks it uses. */
function namesNetwork(job: JobNetwork): boolean {
  return job.noMobile !== undefined || job.noRoaming !== undefined || job.wifis !== undefined
}

/**
 * The jobs of a restored backup with the limits every job had before, or null
 * where the backup stays as it is. One from before jobs had network settings
 * names none, and its runs would otherwise go over mobile data unasked.
 */
export function limitsAfterRestore<J extends JobNetwork>(before: readonly JobNetwork[], restored: readonly J[]): J[] | null {
  const limits = sharedLimits(before)
  if (Object.keys(limits).length === 0 || restored.length === 0 || restored.some(namesNetwork)) return null
  return restored.map((job) => ({ ...limits, ...job }))
}

/**
 * All jobs after an import added some, the new ones with the limits every job
 * had before, or null when none takes any. Other apps' files name no network
 * settings ArrowLoop reads, so a new job would use mobile data unasked.
 */
export function limitsAfterImport<J extends JobNetwork & { name?: string }>(before: readonly J[], after: readonly J[]): J[] | null {
  const limits = sharedLimits(before)
  const names = new Set(before.map((job) => job.name))
  const takes = (job: J) => !names.has(job.name) && !namesNetwork(job)
  if (Object.keys(limits).length === 0 || !after.some(takes)) return null
  return after.map((job) => (takes(job) ? { ...limits, ...job } : job))
}
