import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { ListTable, type ListColumn } from '@glimstone/react/ListTable'

import { Empty, Stack } from '../components/Shell'
import { IconAction } from '../components/IconAction'
import { Menu, type MenuEntry } from '../components/Menu'
import { useNarrow } from '../lib/narrow'
import { DirectionGlyph, DirectionMark } from '../components/Direction'
import { IconAdd, IconGrip, IconSync } from '../components/glyphs'
import { useConfigErrors } from '../components/JobEditor'
import { useJobMenu } from '../components/JobMenu'
import { PageAction, PageActions } from '../components/PageActions'
import { JobStatusLine } from '../components/JobStatusLine'
import { remoteMore, useOtherInstances, useRemoteRun } from '../components/OtherInstances'
import { Card } from '../lib/glimstone/Card'
import { Badge } from '../lib/glimstone/Badge'
import { useJobConfig } from './Editor'
import { useEngineSettings } from './settings/engineSettings'
import type { Finding } from '../lib/anomalies'
import { api, type Job, type OpenConflict, type OtherInstance, type Run, type RunEvent } from '../lib/api'
import { hueVars } from '../lib/appearance'
import { describeCadence, readCadence } from '../lib/cadence'
import { dayTime } from '../lib/dayTime'
import { useReorder } from '../lib/dragLift'
import { sideName } from '../lib/entryLabel'
import { failureLine, sayFailure } from '../lib/failure'
import { useT } from '../lib/i18n'
import { jobStatus } from '../lib/jobList'
import { byJobOrder, stepJob } from '../lib/jobOrder'
import { arrange, dragIds, groupState, headingOf, hueOf, placedFrom, type JobGroup } from '../lib/jobGroups'
import { JobGroupHead, JobGroupWindow } from '../components/JobGroupHead'
import { ConfirmWindow } from '../components/ConfirmWindow'
import { IconTrash } from '../components/glyphs'
import { useJobView } from '../lib/jobView'
import { useOpenJob } from '../lib/openJob'
import { usePlaces } from '../lib/places'
import { navigate } from '../lib/router'
import { remoteJobPath } from '../lib/routes'
import { useStartStop } from '../lib/startStop'
import { useToast } from '../lib/toast'

/**
 * The jobs page: every job as a card of its own that opens its page, with its
 * status, Run now and a More menu with everything else the job's page offers,
 * or in the compact view as one row. Once another instance is connected the
 * jobs can also stand as one list under column heads, a section per instance.
 * Making a job is what the page is for, so it is the corner's action.
 *
 * The cards and rows stand in the engine's order. A handle on each moves a
 * job, by mouse, by a long press on a touch screen, or by Alt and an arrow
 * key, and the first move makes that order the person's own.
 */
export function Jobs({
  jobs,
  findings,
  progress,
  conflicts = [],
  onSaved,
}: {
  jobs: Job[]
  /** The open findings, which decide a held job's status. */
  findings: Finding[]
  progress: Record<string, RunEvent>
  /** The conflicts waiting for an answer, across every job. */
  conflicts?: Pick<OpenConflict, 'job'>[]
  onSaved: () => void
}) {
  const { t } = useT()
  const push = useToast()
  const config = useJobConfig(onSaved)
  useConfigErrors(config)
  const menu = useJobMenu(config)
  const conflicted = useMemo(() => new Set(conflicts.map((c) => c.job)), [conflicts])
  const [instances, reloadInstances] = useOtherInstances()
  const connected = instances.filter((other) => other.state === 'ok')
  // The list by instance only adds something once there are two to group by.
  const [view] = useJobView(connected.length > 0)
  const listed = view === 'list'

  // A moved job keeps its new place while the engine writes the order, and
  // until the job list it then sends has it there too.
  const [order, setOrder] = useState<string[] | null>(null)
  const writing = useRef(false)
  useEffect(() => {
    if (!writing.current) setOrder(null)
  }, [jobs])
  const shown = useMemo(() => {
    if (!order) return jobs
    const rank = byJobOrder(order)
    return [...jobs].sort((a, b) => rank(a.name, b.name))
  }, [jobs, order])
  const list = useRef<HTMLUListElement>(null)
  const [moved, setMoved] = useState('')

  // A job's group as the file has it, or as a drop left it until the file
  // that comes back has it too.
  const groups = config.groups
  const [filed, setFiled] = useState<Record<string, string> | null>(null)
  useEffect(() => {
    if (!writing.current) setFiled(null)
  }, [config.jobs])
  const settings = useMemo(() => new Map((config.jobs ?? []).map((j) => [j.name ?? '', j])), [config.jobs])
  const arranged = useMemo(
    () => arrange(shown.map((j) => ({ name: j.name, group: filed?.[j.name] ?? settings.get(j.name)?.group })), groups),
    [shown, filed, settings, groups],
  )
  const [folded, setFolded] = useFolded()
  const ids = dragIds(arranged, folded)

  async function place(next: string[]) {
    const placed = placedFrom(next, arranged, folded)
    setOrder(placed.map((p) => p.job))
    setFiled(Object.fromEntries(placed.map((p) => [p.job, p.group])))
    writing.current = true
    // Without groups a move is only a new order, which writes nothing else.
    const ok = groups.length > 0 ? await config.regroup(groups, placed) : await config.reorder(placed.map((p) => p.job))
    writing.current = false
    if (!ok) {
      setOrder(null)
      setFiled(null)
    }
  }

  const drag = useReorder(ids, list, 'data-job', (next) => void place(next))

  // Alt and an arrow key, on the handle or on the card's name. Past a
  // group's heading the job joins that group or leaves it. The focus goes
  // back to the same control once the list is drawn in its new order.
  function step(e: KeyboardEvent<HTMLElement>, name: string) {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    const next = stepJob(ids, name, e.key === 'ArrowUp' ? -1 : 1)
    if (next.join('\n') === ids.join('\n')) return
    const which = (e.target as HTMLElement).closest('[data-focus]')?.getAttribute('data-focus')
    void place(next)
    setMoved(t('jobs.moved', { job: name, place: next.filter((id) => headingOf(id) === undefined).indexOf(name) + 1 }))
    requestAnimationFrame(() => {
      const row = [...(list.current?.querySelectorAll<HTMLElement>('[data-job]') ?? [])].find((r) => r.dataset.job === name)
      row?.querySelector<HTMLElement>(`[data-focus="${which}"]`)?.focus()
    })
  }

  // Entries in the configuration the engine does not run, such as a job saved
  // with a side still empty, are listed so they can be finished.
  const drafts = (config.jobs ?? [])
    .map((job, at) => ({ job, at }))
    .filter(({ job, at }) => !jobs.some((j) => j.name === job.name) && at !== menu.editing)

  const nothing = jobs.length === 0 && drafts.length === 0
  // Paused jobs and drafts stay out of "run all", as they would on a schedule.
  const ready = jobs.filter((j) => !j.disabled && !j.running && j.left && j.right)
  const engine = useEngineSettings()
  const paused = !!engine.draft.pauseAutomatic
  const running = jobs.filter((j) => j.running)

  // The engine starts and stops one job at a time, so every job is asked on
  // its own and one refusal leaves the others going. A run waiting for a slot
  // is announced only once it has one, so the jobs are asked for again here.
  function everyJob(names: string[], act: (name: string) => Promise<unknown>) {
    void Promise.allSettled(names.map((name) => act(name))).then((answers) => {
      onSaved()
      const refused = answers.find((a): a is PromiseRejectedResult => a.status === 'rejected')
      if (refused) push((refused.reason as Error).message, 'fail')
    })
  }

  // The group in the window, new or to change, and the one waiting for a yes to its deletion.
  const [editing, setEditing] = useState<JobGroup | null>(null)
  const [deleting, setDeleting] = useState<JobGroup | null>(null)
  const everyPlace = () => placedFrom(dragIds(arranged, new Set()), arranged, new Set())

  function saveGroup(group: JobGroup) {
    const next = groups.some((g) => g.id === group.id) ? groups.map((g) => (g.id === group.id ? group : g)) : [...groups, group]
    void config.regroup(next, everyPlace()).then((ok) => ok && setEditing(null))
  }

  function deleteGroup(group: JobGroup) {
    const placed = everyPlace().map((p) => (p.group === group.id ? { ...p, group: '' } : p))
    void config.regroup(
      groups.filter((g) => g.id !== group.id),
      placed,
    ).then(() => setDeleting(null))
  }

  function runGroup(group: JobGroup) {
    api.runGroup(group.id).then(onSaved, (e: Error) => push(e.message, 'fail'))
  }

  const draftCards = drafts.map(({ job, at }, i) => (
    <DraftCard key={`draft-${at}`} name={job.name || t('edit.unnamed')} hueIndex={shown.length + i} onOpen={() => menu.edit(at, false)} />
  ))

  return (
    <Stack>
      {nothing ? (
        <Card title={t('nav.jobs')} hueIndex={0}>
          <Empty glyph={<IconSync />}>{t('jobs.none')}</Empty>
        </Card>
      ) : listed ? (
        <>
          <JobList
            jobs={shown}
            instances={connected}
            findings={findings}
            conflicted={conflicted}
            progress={progress}
            more={menu.more}
            onAnswered={onSaved}
            onRemoteChanged={reloadInstances}
          />
          {draftCards.length > 0 && <ul className="flex flex-col gap-8">{draftCards}</ul>}
        </>
      ) : (
        <>
          {/* The list is the cards' offsetParent, which a drag measures in. Cards
              and rows alike are as wide as the list, so they tremble as rows. */}
          <ul ref={list} className={`glim-drag-rows relative flex flex-col ${view === 'compact' ? 'gap-2' : 'gap-8'}`}>
            {drag.order.map((id, i) => {
              const heading = headingOf(id)
              const head = heading === undefined ? undefined : arranged.groups.find((g) => g.group.id === heading)
              if (head) {
                const inside = shown.filter((j) => head.jobs.includes(j.name))
                return (
                  <JobGroupHead
                    key={id}
                    group={head.group}
                    hueIndex={hueOf(head.group.color) ?? i}
                    own={hueOf(head.group.color) !== undefined}
                    folded={folded.has(head.group.id)}
                    state={groupState(
                      inside.map((j) =>
                        jobStatus(j, {
                          held: findings.some((f) => f.held && f.job === j.name),
                          conflict: conflicted.has(j.name),
                          notes: false,
                        }),
                      ),
                    )}
                    look={drag.look(id)}
                    onFold={() => setFolded(head.group.id)}
                    onRun={() => runGroup(head.group)}
                    onEdit={() => setEditing(head.group)}
                    onDelete={() => setDeleting(head.group)}
                  />
                )
              }
              const j = shown.find((job) => job.name === id)
              if (!j) return null
              const inGroup = arranged.groups.find((g) => g.jobs.includes(j.name))?.group
              const chosen = hueOf(settings.get(j.name)?.color) ?? hueOf(inGroup?.color)
              const props: JobItemProps = {
                job: j,
                hueIndex: chosen ?? i,
                own: chosen !== undefined,
                nested: !!inGroup,
                held: findings.find((f) => f.held && f.job === j.name),
                note: findings.find((f) => !f.held && f.job === j.name),
                conflict: conflicted.has(j.name),
                event: progress[j.name],
                onAnswered: onSaved,
                more: menu.more(j),
                look: drag.look(j.name),
                onGrab: (e) => drag.press(e, j.name),
                onStep: (e) => step(e, j.name),
                endsDrag: drag.endsDrag,
              }
              return view === 'compact' ? <JobRow key={j.name} {...props} /> : <JobCard key={j.name} {...props} />
            })}
            {draftCards}
          </ul>
          <span className="sr-only" aria-live="polite">
            {moved}
          </span>
        </>
      )}

      {menu.windows}
      {editing && (
        <JobGroupWindow
          group={editing}
          taken={groups.filter((g) => g.id !== editing.id).map((g) => g.name)}
          onSave={saveGroup}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmWindow
          title={t('groups.delete')}
          message={t('groups.deleteAsk', { group: deleting.name })}
          confirmLabel={t('groups.delete')}
          confirmLabelKey="groups.delete"
          confirmGlyph={<IconTrash />}
          cancelLabel={t('confirm.cancel')}
          onConfirm={() => deleteGroup(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}

      <PageActions>
        <Menu
          label={t('list.more')}
          labelKey="list.more"
          size="key"
          items={[
            {
              label: t('groups.add'),
              labelKey: 'groups.add',
              disabled: !config.jobs,
              onSelect: () => setEditing({ id: newGroupId(), name: '' }),
            },
            '-',
            {
              label: t('jobs.runAll'),
              labelKey: 'jobs.runAll',
              disabled: ready.length === 0,
              onSelect: () => everyJob(ready.map((j) => j.name), api.run),
            },
            {
              label: t('jobs.stopAll'),
              labelKey: 'jobs.stopAll',
              disabled: running.length === 0,
              onSelect: () => everyJob(running.map((j) => j.name), api.stopJob),
            },
            {
              label: t(paused ? 'automatic.resume' : 'automatic.pause'),
              labelKey: paused ? 'automatic.resume' : 'automatic.pause',
              disabled: !engine.loaded,
              onSelect: () => engine.patch({ pauseAutomatic: paused ? undefined : true }),
            },
          ]}
        />
        <span data-new="new-job-short" className="flex">
          <PageAction
            primary
            label={t('edit.add')}
            labelKey="edit.add"
            glyph={<IconAdd />}
            disabled={!config.jobs}
            onClick={() => {
              const at = config.add()
              if (at !== null) menu.edit(at, true)
            }}
          />
        </span>
      </PageActions>
    </Stack>
  )
}

// A click on something inside the card that acts by itself must not open the card.
function keepInCard(e: MouseEvent) {
  e.stopPropagation()
}

/** What a card and a compact row both show and do. */
type JobItemProps = {
  job: Job
  hueIndex: number
  /** The hue is a colour somebody chose, which shows with the rainbow off too. */
  own?: boolean
  /** Whether the job stands in a group, which indents it under the heading. */
  nested?: boolean
  /** The finding that holds the job, if a brake does. */
  held?: Finding
  /** A finding about the job that does not hold it. */
  note?: Finding
  /** Whether a conflict of this job waits for an answer. */
  conflict: boolean
  event?: RunEvent
  /** Asks for the jobs again once the engine has answered Run now or Cancel. */
  onAnswered: () => void
  /** Everything the job offers besides Run now, Pause first. */
  more: MenuEntry[]
  /** The drag class: lifted, landing, making room or none. */
  look: string
  /** A press on the handle, which may become a drag. */
  onGrab: (e: PointerEvent<HTMLElement>) => void
  /** A key on the handle or the name, which may move the job. */
  onStep: (e: KeyboardEvent<HTMLElement>) => void
  /** Whether a click is the release of a drag rather than one on the job. */
  endsDrag: (e: { detail: number }) => boolean
}

/** Run now or Cancel, and More beside it, which every job's card and row keep in view. */
function JobButtons({ job, more, onAnswered, narrow = false }: { job: Job; more: MenuEntry[]; onAnswered: () => void; narrow?: boolean }) {
  const { t } = useT()
  const startStop = useStartStop(job, onAnswered)
  return (
    <span data-testid="job-actions" className="flex shrink-0 items-center gap-1.5" onClick={keepInCard}>
      <IconAction
        title={startStop.label}
        labelKey={startStop.labelKey}
        hint={startStop.hint}
        disabled={startStop.disabled}
        className={narrow ? 'glim-glyph-only' : ''}
        onClick={startStop.press}
      />
      <span data-new="job-more" className="flex">
        <Menu label={t('list.more')} labelKey="list.more" items={more} glyphOnly />
      </span>
    </span>
  )
}

/**
 * One job as a card that opens its page wherever it is clicked: its name in
 * the notch, the handle that moves it, the tile of its direction, what it
 * joins and when it runs, its status, and Run now with More beside it.
 */
function JobCard({ job, hueIndex, own, nested, held, note, conflict, event, onAnswered, more, look, onGrab, onStep, endsDrag }: JobItemProps) {
  const { t, locale } = useT()
  const open = useOpenJob()
  const { drives } = usePlaces()
  const status = jobStatus(job, { held: !!held, conflict, notes: !!note })
  const cadence = readCadence(job.schedule ?? '', !!job.watch)

  return (
    <li
      data-testid="job-row"
      data-job={job.name}
      data-new-way="/jobs/:name"
      onClick={(e) => endsDrag(e) || open(job.name)}
      onKeyDown={onStep}
      style={own ? (hueVars(hueIndex) as CSSProperties) : undefined}
      className={`relative cursor-pointer rounded-card ${own ? 'glim-hue-own' : ''} ${nested ? 'ms-6 sm:ms-10' : ''} ${look}`}
    >
      <CardName name={job.name} />
      <Card title={job.name} hueIndex={hueIndex}>
        {/* What the job joins on the left, and on the right its status
            before its buttons. Where the window is too narrow for both, the
            right block moves under the left one. */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <span className="flex min-w-0 flex-1 basis-72 items-center gap-4">
            <Grip name={job.name} onGrab={onGrab} />
            <span className="glim-row-glyph flex h-10 w-10 shrink-0 items-center justify-center rounded-control [&_svg]:h-5 [&_svg]:w-5">
              <DirectionGlyph direction={job.direction} flowing={job.running} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-subline text-stone-textSub">
              {/* Left and right keep their places in every language, so the
                  arrow between them points the way its name says. */}
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 [direction:ltr]">
                <span className="min-w-0 [overflow-wrap:anywhere] rtl:[direction:rtl]">{sideName(job.left, drives)}</span>
                <DirectionMark direction={job.direction} />
                <span className="min-w-0 [overflow-wrap:anywhere] rtl:[direction:rtl]">{sideName(job.right, drives)}</span>
              </span>
              <span className="flex flex-wrap gap-x-4">
                <span data-new={cadence.kind === 'none' ? 'manual-name' : undefined}>
                  {t('jobs.runs', { cadence: describeCadence(cadence, t) })}
                </span>
                {job.nextRun && !job.disabled && (
                  <span>{t('jobs.fact.next', { when: dayTime(job.nextRun, locale, (p) => t('list.when', p)) })}</span>
                )}
                {job.minAgeDays ? <span>{t('jobs.fact.minAge', { days: job.minAgeDays })}</span> : null}
              </span>
              {status === 'failed' && <FailedBecause run={job.recent[0]} />}
            </span>
          </span>
          <span className="ms-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-x-4 gap-y-2">
            <span data-testid="job-status" className="flex justify-end">
              <JobStatusLine job={job} status={status} heldFinding={held?.id} noteFinding={note?.id} event={event} />
            </span>
            <JobButtons job={job} more={more} onAnswered={onAnswered} />
          </span>
        </div>
      </Card>
    </li>
  )
}

/**
 * One job on one line: its name, its status, its last run, and Run now with
 * More beside it. On a phone the status goes under the name and Run now shows
 * its glyph, so the name keeps its room. A click anywhere else opens the job,
 * as on the card.
 */
function JobRow({ job, hueIndex, own, nested, held, note, conflict, event, onAnswered, more, look, onGrab, onStep, endsDrag }: JobItemProps) {
  const { t, locale } = useT()
  const open = useOpenJob()
  const narrow = useNarrow()
  const status = jobStatus(job, { held: !!held, conflict, notes: !!note })
  // The status of a job that ran fine is already the time of that run.
  const last = status !== 'last' && job.recent[0]

  return (
    <li
      data-testid="job-row"
      data-job={job.name}
      data-new-way="/jobs/:name"
      onClick={(e) => endsDrag(e) || open(job.name)}
      onKeyDown={onStep}
      style={hueVars(hueIndex) as CSSProperties}
      className={`glim-card glim-hue ${own ? 'glim-hue-own' : ''} relative flex cursor-pointer items-center gap-3 py-2 ps-2 pe-3 transition-colors hover:bg-hover ${nested ? 'ms-6 sm:ms-10' : ''} ${look}`}
    >
      <CardName name={job.name} />
      <Grip name={job.name} onGrab={onGrab} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
        <span className="flex min-w-0 flex-col sm:flex-1">
          <span className="min-w-0 truncate text-body font-medium">{job.name}</span>
          {status === 'failed' && <FailedBecause run={job.recent[0]} />}
        </span>
        <span data-testid="job-status" className="flex shrink-0 sm:justify-end">
          <JobStatusLine job={job} status={status} heldFinding={held?.id} noteFinding={note?.id} event={event} />
        </span>
      </span>
      {last && (
        <span className="glim-num hidden shrink-0 whitespace-nowrap text-subline text-stone-textSub sm:inline">
          {t('jobs.lastRun', { when: dayTime(last.Finished, locale, (p) => t('list.when', p)) })}
        </span>
      )}
      <JobButtons job={job} more={more} onAnswered={onAnswered} narrow={narrow} />
    </li>
  )
}

const ARROW: Record<Job['direction'], string> = { both: '⇄', leftToRight: '→', rightToLeft: '←' }

/** One row of the list by instance. The fields a column shows are text, so the list sorts, filters and searches them. */
type Line = {
  key: string
  instance: string
  name: string
  way: string
  schedule: string
  next: string
  last: string
  job: Job
  /** The instance the job runs on, where it is not this one. */
  other?: OtherInstance
}

/**
 * Every job of this instance and of the connected ones as one list under
 * column heads: the job with what it joins, its schedule with its next run and
 * how its last run went, a section per instance. A double click or Enter opens
 * a job; its name is a link as well.
 */
function JobList({
  jobs,
  instances,
  findings,
  conflicted,
  progress,
  more,
  onAnswered,
  onRemoteChanged,
}: {
  jobs: Job[]
  instances: OtherInstance[]
  findings: Finding[]
  conflicted: ReadonlySet<string>
  progress: Record<string, RunEvent>
  more: (job: Job) => MenuEntry[]
  onAnswered: () => void
  onRemoteChanged: () => void
}) {
  const { t, locale } = useT()
  const { drives } = usePlaces()
  const open = useOpenJob()
  const when = (at: string) => dayTime(at, locale, (p) => t('list.when', p))
  const line = (job: Job, instance: string, other?: OtherInstance): Line => {
    const finished = job.recent[0]?.Finished
    return {
      key: `${other?.id ?? ''}/${job.name}`,
      instance,
      name: job.name,
      way: `${sideName(job.left, drives)} ${ARROW[job.direction]} ${sideName(job.right, drives)}`,
      schedule: describeCadence(readCadence(job.schedule ?? '', !!job.watch), t),
      next: job.nextRun && !job.disabled ? t('jobs.fact.next', { when: when(job.nextRun) }) : '',
      last: finished ? when(finished) : '',
      job,
      other,
    }
  }
  const lines = [
    ...jobs.map((job) => line(job, t('pairing.thisInstance'))),
    ...instances.flatMap((other) => (other.jobs ?? []).map((job) => line(job, other.name || other.id, other))),
  ]
  const columns: ListColumn[] = [
    { key: 'name', label: t('list.head.job'), sub: 'way' },
    { key: 'schedule', label: t('edit.schedule'), sub: 'next' },
    { key: 'last', label: t('list.head.lastRun') },
    { key: 'actions', label: '', end: true },
  ]
  const openLine = (row: Line) => (row.other ? navigate(remoteJobPath(row.other.id, row.name)) : open(row.name))

  function cell(row: Line, column: ListColumn): ReactNode {
    if (column.key === 'name') return <span className="font-medium text-stone-text">{row.name}</span>
    if (column.key === 'last') {
      const held = row.other ? undefined : findings.find((f) => f.held && f.job === row.name)
      const note = row.other ? undefined : findings.find((f) => !f.held && f.job === row.name)
      const status = jobStatus(row.job, { held: !!held, conflict: !row.other && conflicted.has(row.name), notes: !!note })
      return <JobStatusLine job={row.job} status={status} heldFinding={held?.id} noteFinding={note?.id} event={row.other ? undefined : progress[row.name]} />
    }
    if (column.key === 'actions') {
      return row.other ? (
        <RemoteButtons instance={row.other} job={row.job} onChanged={onRemoteChanged} />
      ) : (
        <JobButtons job={row.job} more={more(row.job)} onAnswered={onAnswered} />
      )
    }
    return undefined
  }

  return (
    <Card title={t('nav.jobs')} hueIndex={0}>
      {/* Enter on a row's button presses that button and must not open the row as well. */}
      <div data-testid="job-list" className="-mx-2" onKeyDown={(e) => (e.target as HTMLElement).closest('button') && e.stopPropagation()}>
        <ListTable<Line>
          label={t('nav.jobs')}
          columns={columns}
          rows={lines}
          rowKey={(row) => row.key}
          search={['name', 'schedule']}
          section={(row) => row.instance}
          text={{
            search: t('list.search'),
            hint: [t('list.tip.sort'), t('list.tip.search')].join(' '),
            noMatch: t('list.noneShown'),
            filterOf: (name) => t('list.filterBy', { name }),
          }}
          cell={cell}
          onOpen={openLine}
        />
      </div>
    </Card>
  )
}

/** Run now or Cancel and More for a job of another instance, in the list by instance. */
function RemoteButtons({ instance, job, onChanged }: { instance: OtherInstance; job: Job; onChanged: () => void }) {
  const { t } = useT()
  const run = useRemoteRun(instance, job, onChanged)
  return (
    <span data-testid="job-actions" className="flex shrink-0 items-center gap-1.5" onClick={keepInCard}>
      <IconAction title={run.label} labelKey={run.labelKey} busy={run.busy} disabled={run.disabled} onClick={run.press} />
      <Menu label={t('list.more')} labelKey="list.more" glyphOnly items={remoteMore(instance, job, t)} />
    </span>
  )
}

/**
 * Why the job's last run failed, cut to one line, with the whole sentence and
 * the engine's words after it on hover.
 */
function FailedBecause({ run }: { run: Run }) {
  const { t, lang } = useT()
  const why = failureLine(run.Err, run.Failure, t, lang)
  const { said, engine } = sayFailure(run.Err, run.Failure, t, lang)
  return (
    <span data-testid="job-failure" data-tip={engine ? `${said} ${engine}` : said} className="min-w-0 truncate text-subline text-statusFail">
      {why}
    </span>
  )
}

/**
 * The handle that moves a job: a drag with the mouse, a long press and a drag
 * on a touch screen, or Alt and an arrow key while it has the focus.
 */
function Grip({ name, onGrab }: { name: string; onGrab: (e: PointerEvent<HTMLElement>) => void }) {
  const { t } = useT()
  return (
    <button
      type="button"
      data-focus="grip"
      data-new="job-order"
      aria-label={t('jobs.move', { job: name })}
      data-tip={t('jobs.moveHint')}
      // A native drag would cancel the pointer and end the move.
      draggable={false}
      onPointerDown={onGrab}
      onClick={keepInCard}
      className="glim-btn-bare flex h-10 w-6 shrink-0 cursor-grab select-none items-center justify-center rounded-control text-stone-textMuted transition-colors [-webkit-touch-callout:none] hover:text-stone-text [&_svg]:h-4 [&_svg]:w-4"
    >
      <IconGrip />
    </button>
  )
}

/**
 * The card's name as a button for the keyboard and screen readers, spread over
 * the card so its focus ring goes round it. A pointer passes through to the
 * card underneath, and a press of Enter reaches the card's click as well.
 */
function CardName({ name }: { name: string }) {
  return <button type="button" data-focus="card" aria-label={name} className="pointer-events-none absolute inset-0 z-10 rounded-card" />
}

/** A job the configuration holds but the engine does not run yet, which opens in the editor. */
function DraftCard({ name, hueIndex, onOpen }: { name: string; hueIndex: number; onOpen: () => void }) {
  const { t } = useT()
  return (
    <li className="relative cursor-pointer" onClick={onOpen}>
      <CardName name={name} />
      <Card title={name} hueIndex={hueIndex}>
        <span className="flex items-center gap-3">
          <span className="glim-row-glyph flex h-10 w-10 shrink-0 items-center justify-center rounded-control [&_svg]:h-5 [&_svg]:w-5">
            <DirectionGlyph direction="both" />
          </span>
          <Badge tone="neutral">{t('edit.unsaved')}</Badge>
        </span>
      </Card>
    </li>
  )
}

/**
 * The groups somebody folded, kept in this browser, since how the list looks
 * on one screen is nobody else's business. Toggling a group folds or opens it.
 */
function useFolded(): [ReadonlySet<string>, (id: string) => void] {
  const KEY = 'arrowloop.foldedGroups'
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[])
    } catch {
      return new Set()
    }
  })
  function toggle(id: string) {
    const next = new Set(folded)
    if (!next.delete(id)) next.add(id)
    setFolded(next)
    try {
      localStorage.setItem(KEY, JSON.stringify([...next]))
    } catch {
      // A browser that keeps nothing still folds for this visit.
    }
  }
  return [folded, toggle]
}

/** A fresh id for a group made here. */
function newGroupId(): string {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
