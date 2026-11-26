import { componentText } from '@glimstone/core'
import { TimePicker as GlimTimePicker } from '@glimstone/react/TimePicker'
import { useMemo } from 'react'

import { useT } from '../lib/i18n'

// Minutes step by five, since a schedule is a cadence rather than an appointment.
const MINUTE_STEP = 5

/** GlimStone's time field in the reader's language. A segment typed empty keeps the last whole time. */
export function TimePicker({ value, onChange, label }: { value: string; onChange: (next: string) => void; label: string }) {
  const { lang } = useT()
  const text = useMemo(() => componentText(lang).timePicker, [lang])
  return (
    <GlimTimePicker
      label={label}
      value={value}
      minuteStep={MINUTE_STEP}
      text={text}
      onChange={(next) => {
        if (next) onChange(next)
      }}
    />
  )
}
