// No React and no api types, so the phone app can share it.

/**
 * How much of a job is done, from 0 to 1, or null without a total. A total
 * that is the last run's count stops short of full, since this one may hold
 * more, and once passed it is no total at all.
 */
export function progressShare(done: number, total: number, guess = false): number | null {
  if (total <= 0 || (guess && done > total)) return null
  return Math.min(guess ? 0.99 : 1, done / total)
}

/** A share as a whole percentage, spaced and signed the reader's way. */
export function percent(share: number, lang: string): string {
  return new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0 }).format(share)
}
