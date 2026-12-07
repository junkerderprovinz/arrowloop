import type { Translate } from './i18n.data.ts'

/** What the relay carried for the group today, against what it carries a day. */
export type RelayUsage = { used: number; daily: number }

// The relay's limits are set in steps of 1000, so 2 GB reads as 2 and not 1.9.
const STEP = 1000
const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const

function unitOf(n: number): number {
  let unit = 0
  while (unit < UNITS.length - 1 && n >= STEP ** (unit + 1)) unit++
  return unit
}

function size(n: number, unit: number, lang: string): string {
  const value = n / STEP ** unit
  const shown = new Intl.NumberFormat(lang, { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value)
  return `${shown} ${UNITS[unit]}`
}

/**
 * The relay card's line on the day's allowance, such as "Today 0.8 GB of 2 GB".
 * The use is named in the unit of the limit unless it would round to nothing there.
 */
export function usageLine(usage: RelayUsage, t: Translate, lang: string): string {
  const unit = unitOf(usage.daily)
  const usedUnit = usage.used >= STEP ** unit / 10 ? unit : unitOf(usage.used)
  return t('relay.usedToday', { used: size(usage.used, usedUnit, lang), daily: size(usage.daily, unit, lang) })
}
