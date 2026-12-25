const STEPS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const

/**
 * A byte count in the units a person reads.
 *
 * Binary steps, as file managers use, with the short suffixes rather than
 * KiB/MiB. One decimal below 10 and none above, so the width stays roughly
 * constant in a list. The number is written the way the language does, such as
 * 2,5 GB in German, and never breaks between the number and its unit.
 */
export function bytes(n: number, lang: string): string {
  if (!Number.isFinite(n) || n <= 0) return '0\u00a0B'
  let value = n
  let step = 0
  while (value >= 1024 && step < STEPS.length - 1) {
    value /= 1024
    step++
  }
  const digits = step > 0 && value < 10 ? 1 : 0
  const shown = new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
  return `${shown}\u00a0${STEPS[step]}`
}
