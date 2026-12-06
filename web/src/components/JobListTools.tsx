import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import { FilterChoice, FilterPanel } from './ListHead'
import { Text } from './Field'
import { IconFilter, IconSort } from './glyphs'
import { PageAction } from './PageActions'
import { Badge } from '../lib/glimstone/Badge'
import { Button } from '../lib/glimstone/Button'
import { useT, type TranslationKey } from '../lib/i18n'
import { hueOf, ownColor } from '../lib/jobGroups'
import { filtering, JOB_SORTS, NO_FILTER, type JobFilter, type JobSort, type ListLook } from '../lib/jobListView'

const HUE_DISC = 'inline-flex rounded-pill p-0.5 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-text'

export const SORT_NAME: Record<JobSort, TranslationKey> = {
  manual: 'jobs.sort.manual',
  lastRun: 'jobs.sort.lastRun',
  nextRun: 'jobs.sort.nextRun',
  created: 'jobs.sort.created',
  name: 'jobs.sort.name',
}

const COLOR_NAME: Record<string, TranslationKey> = { '': 'color.any', none: 'color.none', own: 'color.own' }

function colorName(color: string, t: (key: TranslationKey) => string): string {
  if (ownColor(color)) return `${t('color.own')} ${color}`
  return t(COLOR_NAME[color] ?? (`color.${color}` as TranslationKey))
}

/**
 * The colours the jobs and groups wear, as one row of discs that behaves as a
 * radio group. The chosen disc pressed again lets every colour through.
 */
function ColorFilter({ colors, value, onChange }: { colors: string[]; value: string; onChange: (next: string) => void }) {
  const { t } = useT()
  const row = useRef<HTMLDivElement>(null)
  const tab = colors.includes(value) ? value : colors[0]

  function step(e: KeyboardEvent<HTMLButtonElement>, at: number) {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const by = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    const next = (at + by + colors.length) % colors.length
    onChange(colors[next])
    row.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-meta text-stone-textMuted">{t('edit.color')}</span>
      <div ref={row} role="radiogroup" aria-label={t('edit.color')} className="flex gap-2">
        {colors.map((color, at) => {
          const chosen = color === value
          const name = colorName(color, t)
          return (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={chosen}
              aria-label={name}
              data-tip={name}
              tabIndex={color === tab ? 0 : -1}
              onClick={() => onChange(chosen ? '' : color)}
              onKeyDown={(e) => step(e, at)}
              className={HUE_DISC}
              style={{ border: '2px solid', borderColor: chosen ? 'var(--stone-text)' : 'transparent' }}
            >
              <span aria-hidden className="block h-6 w-6 rounded-pill" style={{ background: ownColor(color) ?? `var(--rb-${hueOf(color)})` }} />
            </button>
          )
        })}
      </div>
    </div>
  )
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
    ...(look.filter.color ? [colorName(look.filter.color, t)] : []),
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
export function JobListTools({ look, colors, onChange }: { look: ListLook; colors: string[]; onChange: (next: ListLook) => void }) {
  const { t } = useT()
  const [open, setOpen] = useState<'filter' | 'sort' | null>(null)
  const filterButton = useRef<HTMLButtonElement>(null)
  const sortButton = useRef<HTMLButtonElement>(null)
  const setFilter = (next: Partial<JobFilter>) => onChange({ ...look, filter: { ...look.filter, ...next } })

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
          {colors.length > 0 && <ColorFilter colors={colors} value={look.filter.color} onChange={(color) => setFilter({ color })} />}
        </FilterPanel>
      )}
      {open === 'sort' && (
        <FilterPanel label={t('list.sort')} anchor={sortButton} narrow onClose={() => setOpen(null)}>
          <FilterChoice<JobSort>
            label={t('jobs.sortTitle')}
            titled={false}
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
