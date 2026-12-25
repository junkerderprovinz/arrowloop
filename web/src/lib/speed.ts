// No React and no api types, so the phone app can share it.
import { MBIT_RATE, type SpeedUnit } from '@glimstone/core/speedUnit'

const BYTES = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const
const SHORT = ['B', 'KB', 'MB', 'GB', 'TB'] as const
const BITS = ['bit/s', 'Kbit/s', MBIT_RATE, 'Gbit/s'] as const

/**
 * A transfer speed given in bytes a second, as "12,4 MB/s" or "104 Mbit/s" in
 * the reader's language. Bytes take binary steps with one decimal below 10,
 * like bytes() in bytes.ts, so a file's size and the speed it moves at read on
 * one scale. Bits step by a thousand, as line speeds are sold. Intl spells the
 * byte unit the reader's way, "Mo/s" in French; a runtime that cannot format
 * units gets the short ones.
 */
export function speed(perSecond: number, lang: string, unit: SpeedUnit = 'bytes'): string {
  const inBits = unit === 'bits'
  const base = inBits ? 1000 : 1024
  const last = (inBits ? BITS : BYTES).length - 1
  let value = Math.max(0, perSecond) * (inBits ? 8 : 1)
  let step = 0
  while (value >= base && step < last) {
    value /= base
    step++
  }
  const digits = step > 0 && value < 10 ? 1 : 0
  const figures = { minimumFractionDigits: digits, maximumFractionDigits: digits }
  const plain = new Intl.NumberFormat(lang, figures).format(value)
  if (inBits) return `${plain} ${BITS[step]}`
  try {
    const spelled = new Intl.NumberFormat(lang, {
      ...figures,
      style: 'unit',
      unit: `${BYTES[step]}-per-second`,
      unitDisplay: 'short',
    }).format(value)
    // Hermes on Android can ignore the unit rather than refuse it.
    if (spelled !== plain) return step === 1 ? capitalK(spelled) : spelled
  } catch {
    // An engine without unit formatting throws a RangeError.
  }
  return `${plain} ${SHORT[step]}/s`
}

/** Intl writes kB, ko and кБ, beside a capital in every larger unit. */
function capitalK(text: string): string {
  return text.replace(/[kк](?=[BotБ])/, (k) => k.toUpperCase())
}
