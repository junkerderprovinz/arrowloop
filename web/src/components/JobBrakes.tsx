import { useEffect, useRef, useState } from 'react'

import { NumberField } from './Field'
import { SettingRow } from './SettingRow'
import { Card } from '../lib/glimstone/Card'
import type { RawJob } from '../lib/api'
import { useT } from '../lib/i18n'
import type { useJobConfig } from '../pages/Editor'

/** How long a typed brake value waits before it is saved, as on the settings page. */
const SETTLE_MS = 700

type Brake = 'brakePercent' | 'changePercent' | 'brakeFloor'

const BRAKES: {
  setting: Brake
  label: 'engine.brakePercent' | 'engine.changePercent' | 'engine.brakeFloor'
  hint: 'engine.brakePercentHint' | 'engine.changePercentHint' | 'engine.brakeFloorHint'
  max: number
}[] = [
  { setting: 'brakePercent', label: 'engine.brakePercent', hint: 'engine.brakePercentHint', max: 100 },
  { setting: 'changePercent', label: 'engine.changePercent', hint: 'engine.changePercentHint', max: 100 },
  { setting: 'brakeFloor', label: 'engine.brakeFloor', hint: 'engine.brakeFloorHint', max: 100000 },
]

/**
 * The brakes that hold a run of this job. They hold whether or not the anomaly
 * notes are on. They are written through the page's own copy of the
 * configuration, so editing the job afterwards keeps them.
 */
export function BrakesCard({
  job,
  config,
  hueIndex,
}: {
  job: string
  config: ReturnType<typeof useJobConfig>
  hueIndex: number
}) {
  const { t } = useT()
  const saved: RawJob = config.jobs?.find((j) => j.name === job) ?? {}
  // What is typed shows at once; the file gets it once the typing settles,
  // since every save makes the engine reload.
  const [typed, setTyped] = useState<Partial<Record<Brake, number>>>({})
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<(() => void) | null>(null)

  const write = (change: Partial<RawJob>) => void config.amend(job, (raw) => ({ ...raw, ...change }))

  // Leaving the page sends a value still waiting to settle.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      pending.current?.()
    },
    [],
  )

  const type = (setting: Brake, value: number) => {
    const next = { ...typed, [setting]: value }
    setTyped(next)
    if (timer.current) clearTimeout(timer.current)
    pending.current = () => write(next)
    timer.current = setTimeout(() => {
      timer.current = null
      pending.current = null
      write(next)
      setTyped({})
    }, SETTLE_MS)
  }

  return (
    <div data-new="job-brakes">
      <Card title={t('job.brakes')} hint={t('job.brakesHint')} hueIndex={hueIndex}>
        {BRAKES.map(({ setting, label, hint, max }) => (
          <SettingRow key={setting} label={t(label)} hint={t(hint)}>
            <NumberField
              value={typed[setting] ?? saved[setting] ?? config.newJob?.[setting] ?? 0}
              min={0}
              max={max}
              label={t(label)}
              onChange={(v) => type(setting, v)}
            />
          </SettingRow>
        ))}
      </Card>
    </div>
  )
}
