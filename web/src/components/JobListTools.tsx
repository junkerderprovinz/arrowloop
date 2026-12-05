import { useRef, useState, type ReactNode } from 'react'

import { FilterChoice, FilterPanel } from './ListHead'
import { Text } from './Field'
import { IconFilter, IconSort } from './glyphs'
import { PageAction } from './PageActions'
import { Badge } from '../lib/glimstone/Badge'
import { Button } from '../lib/glimstone/Button'
import { useT, type TranslationKey } from '../lib/i18n'
import { JOB_COLORS } from '../lib/jobGroups'
import { filtering, JOB_SORTS, NO_FILTER, type JobFilter, type JobSort, type ListLook } from '../lib/jobListView'

export const SORT_NAME: Record<JobSort, TranslationKey> = {
  manual: 'jobs.sort.manual',
  lastRun: 'jobs.sort.lastRun',
  nextRun: 'jobs.sort.nextRun',
  created: 'jobs.sort.created',
  name: 'jobs.sort.name',
}

const COLOR_NAME: Record<string, TranslationKey> = { '': 'color.any', none: 'color.none', own: 'color.own' }

function colorName(color: string): TranslationKey {
  return COLOR_NAME[color] ?? (`color.${color}` as TranslationKey)
}

function Swatch({ color, at }: { color: string; at: number }) {
  const fill =
    color === 'own'
      ? 'conic-gradient(var(--rb-0), var(--rb-2), var(--rb-4), var(--rb-6), var(--rb-0))'
      : color === 'none'
        ? 'linear-gradient(135deg, transparent 42%, var(--stone-textSub) 42%, var(--stone-textSub) 58%, transparent 58%)'
        : `var(--rb-${at})`
  return <span aria-hidden className="block h-3 w-3 rounded-pill border border-stone-textMuted" style={{ background: fill }} />
}

/**
 * The line over the jobs page's cards while a filter narrows them: how, and a
 * button that shows everything again, as a list's Narrowed does.
 */
export function JobListNarrowed({ look, onChange }: { look: ListLook; onChange: (next: ListLook) => void }) {
  const { t } = useT()
  if (!filtering(look.filter)) return null
  const what = [
    ...(look.filter.text.trim() ? [`${t('jobs.filterText')} "${look.filter.text.trim()}"`] : []),
    ...(look.filter.color ? [t(colorName(look.filter.color))] : []),
  ]
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className="flex min-w-0 flex-[1_1_14rem] items-center gap-3 text-subline">
        <Badge tone="active">{t('list.filtered')}</Badge>
        <span className="min-w-0 text-stone-textSub [overflow-wrap:anywhere]">{what.join(' · ')}</span>
      </span>
      <Button label={t('list.showAll')} labelKey="list.showAll" tone="subtle" onClick={() => onChange({ ...look, filter: NO_FILTER })} />
    </div>
  )
}

/**
 * Filter and Sort for the jobs page's corner, beside More, each opening a
 * panel by its button.
 */
export function JobListTools({ look, onChange }: { look: ListLook; onChange: (next: ListLook) => void }) {
  const { t } = useT()
  const [open, setOpen] = useState<'filter' | 'sort' | null>(null)
  const filterButton = useRef<HTMLButtonElement>(null)
  const sortButton = useRef<HTMLButtonElement>(null)
  const setFilter = (next: Partial<JobFilter>) => onChange({ ...look, filter: { ...look.filter, ...next } })

  const colors = [
    { value: '', label: t('color.any') },
    { value: 'none', label: t('color.none'), icon: <Swatch color="none" at={0} /> },
    ...JOB_COLORS.map((color, at) => ({ value: color, label: t(colorName(color)), icon: <Swatch color={color} at={at} /> })),
    { value: 'own', label: t('color.own'), icon: <Swatch color="own" at={0} /> },
  ]

  return (
    <span data-new="job-list-tools" className="flex items-center gap-2.5">
      <Marked on={filtering(look.filter)}>
        <PageAction
          ref={filterButton}
          label={t('list.filter')}
          labelKey="list.filter"
          glyph={<IconFilter />}
          title={t('jobs.filterHint')}
          panel={open === 'filter'}
          onClick={() => setOpen((was) => (was === 'filter' ? null : 'filter'))}
        />
      </Marked>
      <Marked on={look.sort !== 'manual'}>
        <PageAction
          ref={sortButton}
          label={t('list.sort')}
          labelKey="list.sort"
          glyph={<IconSort />}
          title={t('jobs.sortHint')}
          panel={open === 'sort'}
          onClick={() => setOpen((was) => (was === 'sort' ? null : 'sort'))}
        />
      </Marked>

      {open === 'filter' && (
        <FilterPanel label={t('list.filter')} anchor={filterButton} onClose={() => setOpen(null)}>
          <label className="flex flex-col gap-1.5">
            <span className="text-meta text-stone-textMuted">{t('jobs.filterText')}</span>
            <Text value={look.filter.text} onChange={(text) => setFilter({ text })} placeholder={t('jobs.filterTextPlaceholder')} />
          </label>
          <FilterChoice label={t('edit.color')} options={colors} value={look.filter.color} onChange={(color) => setFilter({ color })} />
        </FilterPanel>
      )}
      {open === 'sort' && (
        <FilterPanel label={t('list.sort')} anchor={sortButton} onClose={() => setOpen(null)}>
          <FilterChoice<JobSort>
            label={t('jobs.sortTitle')}
            options={JOB_SORTS.map((sort) => ({ value: sort, label: t(SORT_NAME[sort]) }))}
            value={look.sort}
            onChange={(sort) => {
              onChange({ ...look, sort })
              setOpen(null)
            }}
          />
        </FilterPanel>
      )}
    </span>
  )
}

/** A button that narrows or orders the list carries the accent dot, so a changed list never passes for the plain one. */
function Marked({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className="relative flex">
      {children}
      {on && <span aria-hidden className="pointer-events-none absolute -end-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-accent" />}
    </span>
  )
}
