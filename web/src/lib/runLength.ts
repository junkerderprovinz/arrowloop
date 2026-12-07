import { amount } from './anomalies'
import type { Translate } from './i18n.data'

/**
 * Returns how long a run took, in the units a job's usual run time is given
 * in. A run still going counts up to `now`, or has no length without one.
 * Minutes and seconds as 0:31 read as a time of day.
 */
export function runLength(
  run: { Started: string; Finished: string; Running?: boolean },
  t: Translate,
  lang: string,
  now?: number,
): string | null {
  const end = run.Running || !run.Finished ? now : Date.parse(run.Finished)
  if (end === undefined) return null
  const secs = Math.max(0, Math.round((end - Date.parse(run.Started)) / 1000))
  return amount('duration', secs, t, lang)
}
