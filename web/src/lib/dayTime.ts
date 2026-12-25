import { capitalized } from './capitalized'

const HALF_A_YEAR = 182 * 86_400_000

/** Whether a day and month alone could be read as the wrong year. */
export function needsYear(at: Date, now: Date): boolean {
  return Math.abs(now.getTime() - at.getTime()) > HALF_A_YEAR
}

type Join = (parts: { day: string; time: string }) => string

/**
 * A moment as its day and time, spelled out where it is near: "Today, 03:51",
 * "Yesterday, 03:48", "Sunday, 04:10", and an older one with its digits, with
 * the year when it is far off. The joining sentence comes from the table, since
 * German adds "Uhr" and English adds nothing.
 */
export function dayTime(when: string | Date, locale: string, join: Join, now: Date = new Date()): string {
  return dayTimeWithin(when, locale, ({ day, time }) => join({ day: capitalized(day, locale), time }), now)
}

/** dayTime for the middle of a line, as in "next run today, 18:13". */
export function dayTimeWithin(when: string | Date, locale: string, join: Join, now: Date = new Date()): string {
  const at = new Date(when)
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(now) - midnight(at)) / 86_400_000)
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(at)

  let day: string
  if (days === 0 || days === 1) {
    day = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-days, 'day')
  } else if (days > 1 && days < 7) {
    day = new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(at)
  } else {
    day = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', ...(needsYear(at, now) && { year: 'numeric' }) }).format(at)
  }
  return join({ day, time })
}
