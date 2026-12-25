import { describe, expect, it } from 'vitest'

import { dayTime, dayTimeWithin } from './dayTime'

const now = new Date(2026, 9, 12, 9, 0)
const en = ({ day, time }: { day: string; time: string }) => `${day}, ${time}`
const de = ({ day, time }: { day: string; time: string }) => `${day}, ${time} Uhr`

describe('dayTime', () => {
  it('names today and yesterday', () => {
    expect(dayTime(new Date(2026, 9, 12, 3, 51), 'en-GB', en, now)).toBe('Today, 03:51')
    expect(dayTime(new Date(2026, 9, 11, 3, 48), 'de', de, now)).toBe('Gestern, 03:48 Uhr')
  })

  it('spells out a day of the last week', () => {
    expect(dayTime(new Date(2026, 9, 7, 4, 10), 'en-GB', en, now)).toBe('Wednesday, 04:10')
    expect(dayTime(new Date(2026, 9, 7, 4, 10), 'de', de, now)).toBe('Mittwoch, 04:10 Uhr')
  })

  it('keeps the digits of an older date', () => {
    expect(dayTime(new Date(2026, 8, 28, 3, 46), 'de', de, now)).toBe('28.09., 03:46 Uhr')
  })

  it('adds the year once the day alone could mean another one', () => {
    expect(dayTime(new Date(2024, 9, 12, 3, 46), 'de', de, now)).toBe('12.10.2024, 03:46 Uhr')
    expect(dayTime(new Date(2026, 1, 3, 3, 46), 'en-GB', en, now)).toBe('03/02/2026, 03:46')
  })

  it('leaves the year out just after New Year', () => {
    expect(dayTime(new Date(2026, 11, 20, 3, 46), 'de', de, new Date(2027, 0, 3))).toBe('20.12., 03:46 Uhr')
  })
})

describe('dayTimeWithin', () => {
  it('writes the day as it stands in the middle of a line', () => {
    expect(dayTimeWithin(new Date(2026, 9, 12, 3, 51), 'en-GB', en, now)).toBe('today, 03:51')
    expect(dayTimeWithin(new Date(2026, 9, 11, 3, 48), 'de', de, now)).toBe('gestern, 03:48 Uhr')
  })

  it('leaves a weekday as the language writes it', () => {
    expect(dayTimeWithin(new Date(2026, 9, 7, 4, 10), 'de', de, now)).toBe('Mittwoch, 04:10 Uhr')
    expect(dayTimeWithin(new Date(2026, 9, 7, 4, 10), 'fr', en, now)).toBe('mercredi, 04:10')
  })
})
