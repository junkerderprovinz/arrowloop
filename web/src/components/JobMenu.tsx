import { useState, type ReactNode } from 'react'

import { JobEditor, RemoveJobDialog } from './JobEditor'
import type { MenuItem } from './Menu'
import type { useJobConfig } from '../pages/Editor'
import type { Job } from '../lib/api'
import { useGoTo } from '../lib/goTo'
import { useT } from '../lib/i18n'
import { jobCardPlace, type JobPageCard } from '../lib/jobCards'
import { navigate } from '../lib/router'

type JobConfig = ReturnType<typeof useJobConfig>

/**
 * Everything a job's row offers besides Run now, for its More menu, and the
 * windows those entries open. Only a job in the configuration file can be
 * paused, edited, copied or removed from here; the preview, the check and the
 * duplicate search are cards on the job's page and open it at theirs.
 */
export function useJobMenu(config: JobConfig): {
  more: (job: Job) => MenuItem[]
  edit: (at: number, added: boolean) => void
  editing: number | null
  windows: ReactNode
} {
  const { t } = useT()
  const goTo = useGoTo()
  const [editing, setEditing] = useState<{ at: number; added: boolean } | null>(null)
  const [removing, setRemoving] = useState<number | null>(null)

  function more(job: Job): MenuItem[] {
    const at = config.jobs?.findIndex((raw) => raw.name === job.name) ?? -1
    const card = (which: JobPageCard) => () => navigate(jobCardPlace(job.name, which))
    const saved: MenuItem[] =
      at === -1
        ? []
        : [
            {
              label: job.disabled ? t('jobs.resume') : t('jobs.pause'),
              labelKey: job.disabled ? 'jobs.resume' : 'jobs.pause',
              tip: job.disabled ? (job.running ? t('jobs.resumeRunningHint') : undefined) : t('jobs.pauseHint'),
              disabled: config.busy,
              onSelect: () => void config.setDisabled(job.name, !job.disabled),
            },
            { label: t('job.edit'), labelKey: 'job.edit', onSelect: () => setEditing({ at, added: false }) },
            {
              label: t('edit.duplicate'),
              labelKey: 'edit.duplicate',
              onSelect: () => setEditing({ at: config.duplicate(at), added: true }),
            },
          ]
    return [
      ...saved,
      { label: t('jobs.preview'), labelKey: 'jobs.preview', onSelect: card('preview') },
      { label: t('jobs.check'), labelKey: 'jobs.check', onSelect: card('check') },
      { label: t('jobs.dupes'), labelKey: 'jobs.dupes', onSelect: card('dupes') },
      { label: t('edit.openTrash'), labelKey: 'edit.openTrash', onSelect: () => goTo({ tab: 'trash', job: job.name }) },
      ...(at === -1 ? [] : [{ label: t('edit.remove'), labelKey: 'edit.remove' as const, onSelect: () => setRemoving(at) }]),
    ]
  }

  const windows = (
    <>
      {editing && config.jobs?.[editing.at] && (
        <JobEditor config={config} at={editing.at} added={editing.added} onClose={() => setEditing(null)} />
      )}
      {removing !== null && <RemoveJobDialog config={config} at={removing} onClose={() => setRemoving(null)} />}
    </>
  )

  return { more, edit: (at, added) => setEditing({ at, added }), editing: editing?.at ?? null, windows }
}
