import { NumberField } from '@glimstone/react/NumberField'
import { useRef, useState } from 'react'

import { AskButton } from '../../components/AskButton'
import { FieldRow } from '../../components/Field'
import { IconTrash } from '../../components/glyphs'
import { ToggleRow } from '../../components/ToggleRow'
import { api } from '../../lib/api'
import { errorText } from '../../lib/errorText'
import { Card } from '../../lib/glimstone/Card'
import { keepDays, keepSetting } from '../../lib/historyKeep'
import { useT } from '../../lib/i18n'
import { useToast } from '../../lib/toast'
import { Reading, useEngineSettings } from './engineSettings'
import { wholeNumber } from './rows'

/** How long the history keeps a run, and a way to drop the older ones now. */
export function HistoryCard({ hueIndex }: { hueIndex: number }) {
  const { t } = useT()
  const push = useToast()
  const { loaded, draft, patch, error } = useEngineSettings()
  const [busy, setBusy] = useState(false)
  // The days to go back to when the switch is turned off again.
  const before = useRef<number | null>(null)
  if (!loaded) return <Reading title={t('nav.history')} error={error} hueIndex={hueIndex} />

  const days = keepDays(draft.historyKeep)
  const forever = days === 0

  async function remove() {
    setBusy(true)
    try {
      const { runs } = await api.pruneHistory()
      push(t('history.deletedOld', { count: runs }))
    } catch (e) {
      push(errorText(t, e), 'fail')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title={t('nav.history')} hueIndex={hueIndex}>
      <ToggleRow
        label={t('history.keepForever')}
        checked={forever}
        onChange={(on) => {
          if (on) before.current = days
          patch({ historyKeep: keepSetting(on ? 0 : (before.current ?? keepDays(undefined))) })
        }}
      />
      {/* Absent rather than dimmed while every run is kept, as the other switches do it. */}
      {!forever && (
        <>
          <FieldRow label={t('history.keepFor')}>
            <NumberField
              value={days}
              min={0}
              max={36500}
              aria-label={t('history.keepFor')}
              unit={t('schedule.unit.day')}
              onChange={(e) => {
                const next = wholeNumber(e.currentTarget.value)
                if (next !== null) patch({ historyKeep: keepSetting(next) })
              }}
            />
          </FieldRow>
          <FieldRow label={t('history.deleteOld')} hint={t('history.deleteOldStays')}>
            <AskButton
              label={t('history.deleteOldButton')}
              labelKey="history.deleteOldButton"
              glyph={<IconTrash />}
              disabled={busy}
              onConfirm={remove}
            />
          </FieldRow>
        </>
      )}
    </Card>
  )
}
