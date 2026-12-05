import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { EmptyState } from '@glimstone/react/EmptyState'
import { ListRow } from '@glimstone/react/ListRow'
import { ListTable, type ListColumn } from '@glimstone/react/ListTable'

import { Empty, Stack } from '../components/Shell'
import { IconAction } from '../components/IconAction'
import { Menu, type MenuEntry } from '../components/Menu'
import { DirectionGlyph } from '../components/Direction'
import { IconAdd, IconSync } from '../components/glyphs'
import { useConfigErrors } from '../components/JobEditor'
import { useJobMenu } from '../components/JobMenu'
import { PageAction, PageActions } from '../components/PageActions'
import { JobStatusLine } from '../components/JobStatusLine'
import { remoteMore, useOtherInstances, useRemoteRun } from '../components/OtherInstances'
import { Card } from '../lib/glimstone/Card'
import { Badge } from '../lib/glimstone/Badge'
import { Button } from '../lib/glimstone/Button'
import { JobListTools, SORT_NAME } from '../components/JobListTools'
import { useJobConfig } from './Editor'
import { useEngineSettings } from './settings/engineSettings'
import type { Finding } from '../lib/anomalies'
import { api, type Job, type OpenConflict, type OtherInstance, type RunEvent } from '../lib/api'
import { hueVars } from '../lib/appearance'
import { describeCadence, readCadence } from '../lib/cadence'
import { dayTime } from '../lib/dayTime'
import { useReorder } from '../lib/dragLift'
import { sideName } from '../lib/entryLabel'
import { sayFailure } from '../lib/failure'
import { glyphFor } from '../lib/glyphFor'
import { useT } from '../lib/i18n'
import { jobStatus } from '../lib/jobList'
import { byJobOrder, stepJob } from '../lib/jobOrder'
import { arrange, dragIds, groupState, groupsInOrder, headingOf, moveGroup, placedByGroups, placedFrom, type JobGroup } from '../lib/jobGroups'
import { chosenColor } from '../lib/jobColor'
import { rowMenu, rowStatus, wayLine } from '../lib/jobRow'
import { filtering, listShown, NO_FILTER, passes, PLAIN_LOOK, readLook, type Facts, type ListLook } from '../lib/jobListView'
import { JobGroupCard, JobGroupWindow, newGroupId, ownPress } from '../components/JobGroupCard'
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
 * The jobs page: every job as a row that opens its page, with its status, Run
 * now and a More menu with everything else the job's page offers, on two lines
 * or in the compact view on one. The jobs without a group stand in one card
 * and each group in a card of its own below it. Once another instance is
 * connected the jobs can also stand as one list under column heads, a section
 * per instance. Making a job is what the page is for, so it is the corner's
 * action.
 *
 * The rows stand in the engine's order. Holding the mouse button or a finger
 * on a job or a group's card lifts it to be dragged, a job into another card
 * too, and Alt with an arrow key or its menu moves it a place. The first move
 * makes that order the person's own. Filter and Sort above them narrow and
 * order the list for this browser, and while either is on a held job says why
 * it stays put rather than lifting, since a move could not keep its place.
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
  const { t, lang } = useT()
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
  const list = useRef<HTMLDivElement>(null)
  const [moved, setMoved] = useState('')

  // A job's group and the groups' order as the file has them, or as a drop
  // left them until the file that comes back has them too.
  const [regrouped, setRegrouped] = useState<JobGroup[] | null>(null)
  const groups = regrouped ?? config.groups
  const [filed, setFiled] = useState<Record<string, string> | null>(null)
  useEffect(() => {
    if (writing.current) return
    setFiled(null)
    setRegrouped(null)
  }, [config.jobs])
  const settings = useMemo(() => new Map((config.jobs ?? []).map((j) => [j.name ?? '', j])), [config.jobs])
  const arranged = useMemo(
    () => arrange(shown.map((j) => ({ name: j.name, group: filed?.[j.name] ?? settings.get(j.name)?.group })), groups),
    [shown, filed, settings, groups],
  )
  const [look, setLook] = useListLook()
  const narrowed = filtering(look.filter)
  const locked = narrowed || look.sort !== 'manual'
  const facts = useMemo(
    () =>
      new Map<string, Facts>(
        shown.map((j) => [
          j.name,
          {
            lastRun: j.recent[0]?.Finished ?? j.lastSuccess,
            nextRun: j.disabled ? undefined : j.nextRun,
            created: settings.get(j.name)?.created,
            color: settings.get(j.name)?.color,
          },
        ]),
      ),
    [shown, settings],
  )
  const showing = useMemo(() => listShown(arranged, facts, look.filter, look.sort, lang), [arranged, facts, look, lang])
  const [folded, setFolded] = useFolded()
  // A group's heading carries its jobs, so they leave the list while it is held.
  const [carried, setCarried] = useState<string | null>(null)
  const hidden = carried ? new Set([...folded, carried]) : folded
  const ids = dragIds(showing, hidden)

  // A move in a sorted or filtered list would have no place to keep, so it is
  // refused with what to change instead.
  function lockedWhy(): string {
    const why: string[] = []
    if (look.sort !== 'manual') {
      why.push(t('jobs.sortedNoDrag', { order: t(SORT_NAME[look.sort]), manual: t('jobs.sort.manual'), sort: t('list.sort') }))
    }
    if (narrowed) why.push(t('jobs.filteredNoDrag', { showAll: t('list.showAll') }))
    return why.join(' ')
  }

  function place(next: string[]) {
    // A heading that moved changes only the groups' order: every job keeps its
    // group, wherever the heading was let go among the jobs without one.
    const nextGroups = groupsInOrder(next, groups)
    const regroup = nextGroups.some((g, i) => g.id !== groups[i]?.id)
    void write(nextGroups, regroup ? placedByGroups(arranged, nextGroups) : placedFrom(next, arranged, hidden))
  }

  async function write(nextGroups: JobGroup[], placed: { job: string; group: string }[]) {
    setOrder(placed.map((p) => p.job))
    setFiled(Object.fromEntries(placed.map((p) => [p.job, p.group])))
    setRegrouped(nextGroups)
    writing.current = true
    // Without groups a move is only a new order, which writes nothing else.
    const ok = groups.length > 0 ? await config.regroup(nextGroups, placed) : await config.reorder(placed.map((p) => p.job))
    writing.current = false
    if (!ok) {
      setOrder(null)
      setFiled(null)
      setRegrouped(null)
    }
  }

  const drag = useReorder(ids, list, 'data-job', place, {
    holdMouse: true,
    holds: (id) => headingOf(id) !== undefined,
    // A folded group opens for a job that rests in its card, so the job can be
    // let go among the group's jobs.
    onRest: (holder) => {
      const group = headingOf(holder)
      if (group !== undefined && folded.has(group)) setFolded(group)
    },
    locked: locked ? () => push(lockedWhy(), 'warn') : undefined,
  })
  useEffect(() => setCarried((drag.held && headingOf(drag.held)) ?? null), [drag.held])

  // Moves a job a place, past a group's heading into that group or out of it,
  // and says where it went. The focus goes back to the same control once the
  // list is drawn in its new order.
  function stepTo(name: string, by: -1 | 1, which?: string | null) {
    const next = stepJob(ids, name, by)
    if (next.join('\n') === ids.join('\n')) return
    place(next)
    setMoved(t('jobs.moved', { job: name, place: next.filter((id) => headingOf(id) === undefined).indexOf(name) + 1 }))
    if (!which) return
    requestAnimationFrame(() => {
      const row = [...(list.current?.querySelectorAll<HTMLElement>('[data-job]') ?? [])].find((r) => r.dataset.job === name)
      row?.querySelector<HTMLElement>(`[data-focus="${which}"]`)?.focus()
    })
  }

  // Alt and an arrow key on a job's row or a group's heading.
  function step(e: KeyboardEvent<HTMLElement>, id: string) {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    if (locked) {
      push(lockedWhy(), 'warn')
      return
    }
    const by = e.key === 'ArrowUp' ? -1 : 1
    const group = headingOf(id)
    if (group !== undefined) shiftGroup(group, by)
    else stepTo(id, by, (e.target as HTMLElement).closest('[data-focus]')?.getAttribute('data-focus'))
  }

  function shiftGroup(id: string, by: -1 | 1) {
    const next = moveGroup(groups, id, by)
    if (next.every((g, i) => g.id === groups[i]?.id)) return
    void write(next, placedByGroups(arranged, next))
    setMoved(t('groups.moved', { group: groups.find((g) => g.id === id)?.name ?? '', place: next.findIndex((g) => g.id === id) + 1 }))
  }

  // The two moves at the end of a job's or a group's menu, for those who use
  // neither a mouse nor the keys.
  function moves(at: { first: boolean; last: boolean }, act: (by: -1 | 1) => void): MenuEntry[] {
    const tip = locked ? lockedWhy() : undefined
    return [
      '-',
      { label: t('jobs.moveUp'), labelKey: 'jobs.moveUp', disabled: locked || at.first, tip, onSelect: () => act(-1) },
      { label: t('jobs.moveDown'), labelKey: 'jobs.moveDown', disabled: locked || at.last, tip, onSelect: () => act(1) },
    ]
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

  const draftsShown = narrowed ? drafts.filter(({ job }) => passes(job.name ?? '', job.color, look.filter, lang)) : drafts
  const hidesAll = narrowed && showing.loose.length === 0 && showing.groups.length === 0 && draftsShown.length === 0
  const draftRows = draftsShown.map(({ job, at }, i) => (
    <DraftRow key={`draft-${at}`} name={job.name || t('edit.unnamed')} hueIndex={shown.length + i} onOpen={() => menu.edit(at, false)} />
  ))

  // The order as it is drawn, cut into cards: the jobs without a group, then
  // each group with its own. A job carried into a card takes its colour there.
  const loose: { name: string; at: number }[] = []
  const grouped: { id: string; jobs: { name: string; at: number }[] }[] = []
  drag.order.forEach((id, at) => {
    const group = headingOf(id)
    if (group !== undefined) grouped.push({ id: group, jobs: [] })
    else (grouped.at(-1)?.jobs ?? loose).push({ name: id, at })
  })

  function jobRow(name: string, at: number, group?: JobGroup) {
    const j = shown.find((job) => job.name === name)
    if (!j) return null
    const slot = ids.indexOf(name)
    return (
      <JobItem
        key={name}
        job={j}
        roomy={view !== 'compact'}
        hueIndex={at}
        own={chosenColor(settings.get(name)?.color) ?? chosenColor(group?.color)}
        held={findings.find((f) => f.held && f.job === name)}
        note={findings.find((f) => !f.held && f.job === name)}
        conflict={conflicted.has(name)}
        event={progress[name]}
        onAnswered={onSaved}
        more={[...menu.more(j), ...moves({ first: slot === 0, last: slot === ids.length - 1 }, (by) => stepTo(name, by))]}
        look={drag.look(name)}
        onGrab={(e) => ownPress(e) && drag.press(e, name)}
        onStep={(e) => step(e, name)}
        endsDrag={drag.endsDrag}
      />
    )
  }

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
          {draftRows.length > 0 && (
            <Card hueIndex={0}>
              <ul className="-mx-2 flex flex-col gap-0.5">{draftRows}</ul>
            </Card>
          )}
        </>
      ) : (
        <>
          <JobListTools look={look} onChange={setLook} />
          {/* The rows' cards stand in this box, which a drag measures in. */}
          <div ref={list} className="al-job-list glim-drag-rows relative flex flex-col gap-8">
            {(loose.length > 0 || draftRows.length > 0 || hidesAll) && (
              <Card title={t('nav.jobs')} hueIndex={0} data-held={loose.some((job) => job.name === drag.held) ? 'true' : undefined}>
                {hidesAll && (
                  <EmptyState
                    nested
                    glyph={<IconSync />}
                    title={t('list.noneShown')}
                    action={
                      <Button label={t('list.showAll')} labelKey="list.showAll" tone="subtle" onClick={() => setLook({ ...look, filter: NO_FILTER })} />
                    }
                  />
                )}
                {(loose.length > 0 || draftRows.length > 0) && (
                  <ul className="-mx-2 flex flex-col gap-0.5">
                    {loose.map(({ name, at }) => jobRow(name, at))}
                    {draftRows}
                  </ul>
                )}
              </Card>
            )}
            {grouped.map(({ id, jobs: inCard }, nth) => {
              const head = arranged.groups.find((g) => g.group.id === id)
              if (!head) return null
              const inside = shown.filter((j) => head.jobs.includes(j.name))
              const own = chosenColor(head.group.color)
              const rank = groups.findIndex((g) => g.id === id)
              return (
                <JobGroupCard
                  key={id}
                  group={head.group}
                  hueIndex={nth + (loose.length > 0 || draftRows.length > 0 || hidesAll ? 1 : 0)}
                  own={own}
                  folded={folded.has(id)}
                  state={groupState(
                    inside.map((j) =>
                      jobStatus(j, {
                        held: findings.some((f) => f.held && f.job === j.name),
                        conflict: conflicted.has(j.name),
                        notes: false,
                      }),
                    ),
                  )}
                  holding={inCard.some((job) => job.name === drag.held)}
                  look={drag.look(`group:${id}`)}
                  moves={moves({ first: rank === 0, last: rank === groups.length - 1 }, (by) => shiftGroup(id, by))}
                  onGrab={(e) => drag.press(e, `group:${id}`)}
                  onStep={(e) => step(e, `group:${id}`)}
                  onFold={() => setFolded(id)}
                  onRun={() => runGroup(head.group)}
                  onEdit={() => setEditing(head.group)}
                  onDelete={() => setDeleting(head.group)}
                >
                  {inCard.map(({ name, at }) => jobRow(name, at, head.group))}
                </JobGroupCard>
              )
            })}
          </div>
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

// A click on a button inside a row that acts by itself must not open the row.
function keepInRow(e: MouseEvent) {
  e.stopPropagation()
}

// ListRow draws its More button itself, so the mark What's new looks for is
// set on the element it renders.
function markMore(li: HTMLLIElement | null) {
  li?.querySelector('.glim-list-row-more')?.setAttribute('data-new', 'job-more')
}

/** Run now or Cancel, and More beside it, for a job in the list by instance. */
function JobButtons({ job, more, onAnswered }: { job: Job; more: MenuEntry[]; onAnswered: () => void }) {
  const { t } = useT()
  const startStop = useStartStop(job, onAnswered)
  return (
    <span data-testid="job-actions" className="flex shrink-0 items-center gap-1.5" onClick={keepInRow}>
      <IconAction title={startStop.label} labelKey={startStop.labelKey} hint={startStop.hint} disabled={startStop.disabled} onClick={startStop.press} />
      <span data-new="job-more" className="flex">
        <Menu label={t('list.more')} labelKey="list.more" items={more} glyphOnly />
      </span>
    </span>
  )
}

/**
 * One job as a row of the list that opens its page wherever it is clicked:
 * the tile of its direction, its name, how its last run went and Run now
 * with More beside it. On two lines, what it joins and when it runs stand
 * under the name; the bubble beside the name holds why the last run failed
 * and whatever else the row leaves out.
 */
function JobItem({
  job,
  roomy,
  hueIndex,
  own,
  held,
  note,
  conflict,
  event,
  onAnswered,
  more,
  look,
  onGrab,
  onStep,
  endsDrag,
}: {
  job: Job
  /** Two lines rather than one. */
  roomy: boolean
  hueIndex: number
  /** The hue variables of a colour somebody chose for the job or its group, which shows with the rainbow off too. */
  own?: CSSProperties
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
  /** A press on the job, which becomes a drag once held. */
  onGrab: (e: PointerEvent<HTMLElement>) => void
  /** A key on the row, which may move the job. */
  onStep: (e: KeyboardEvent<HTMLElement>) => void
  /** Whether a click is the release of a drag rather than one on the job. */
  endsDrag: (e: { detail: number }) => boolean
}) {
  const { t, lang, locale } = useT()
  const open = useOpenJob()
  const { drives } = usePlaces()
  const startStop = useStartStop(job, onAnswered)
  const status = jobStatus(job, { held: !!held, conflict, notes: !!note })
  const cadence = readCadence(job.schedule ?? '', !!job.watch)
  const when = (at: string) => dayTime(at, locale, (p) => t('list.when', p))
  const last = job.recent[0]

  const facts = [
    wayLine(sideName(job.left, drives), job.direction, sideName(job.right, drives)),
    t('jobs.runs', { cadence: describeCadence(cadence, t) }),
    ...(job.nextRun && !job.disabled ? [t('jobs.fact.next', { when: when(job.nextRun) })] : []),
    ...(job.minAgeDays ? [t('jobs.fact.minAge', { days: job.minAgeDays })] : []),
  ]
  let failure: string | undefined
  if (status === 'failed') {
    const { said, engine } = sayFailure(last.Err, last.Failure, t, lang)
    failure = engine ? `${said} ${engine}` : said
  }
  // The status of a job that ran fine is already the time of that run.
  const lastRun = status !== 'last' && last?.Finished ? t('jobs.lastRun', { when: when(last.Finished) }) : undefined
  const tip = [failure, ...(roomy ? [] : facts), lastRun].filter(Boolean).join(' · ')
  const plain = rowStatus(status, last?.Finished ? when(last.Finished) : '', t('status.failed'))

  return (
    <li
      ref={markMore}
      data-testid="job-row"
      data-job={job.name}
      data-new-way="/jobs/:name"
      onPointerDown={onGrab}
      onKeyDown={onStep}
      className={`relative select-none rounded-control [-webkit-touch-callout:none] ${look}`}
    >
      <ListRow
        name={job.name}
        tip={tip || undefined}
        meta={roomy ? facts.join(' · ') : undefined}
        tile={<DirectionGlyph direction={job.direction} flowing={job.running} />}
        status={plain}
        badges={
          plain ? undefined : (
            <span data-testid="job-status" className="flex">
              <JobStatusLine job={job} status={status} heldFinding={held?.id} noteFinding={note?.id} event={event} />
            </span>
          )
        }
        action={{ label: startStop.label, labelKey: startStop.labelKey, disabled: startStop.disabled, onClick: startStop.press }}
        menu={{ label: t('list.more'), items: rowMenu(more, glyphFor) }}
        onClick={(e) => endsDrag(e) || open(job.name)}
        data-focus="row"
        data-new={cadence.kind === 'none' ? 'manual-name' : undefined}
        aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
        style={own ?? (hueVars(hueIndex) as CSSProperties)}
        className={`glim-hue glim-tint ${own ? 'glim-hue-own' : ''}`}
      />
    </li>
  )
}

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
      way: wayLine(sideName(job.left, drives), job.direction, sideName(job.right, drives)),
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
    <span data-testid="job-actions" className="flex shrink-0 items-center gap-1.5" onClick={keepInRow}>
      <IconAction title={run.label} labelKey={run.labelKey} busy={run.busy} disabled={run.disabled} onClick={run.press} />
      <Menu label={t('list.more')} labelKey="list.more" glyphOnly items={remoteMore(instance, job, t)} />
    </span>
  )
}

/** A job the configuration holds but the engine does not run yet, which opens in the editor. */
function DraftRow({ name, hueIndex, onOpen }: { name: string; hueIndex: number; onOpen: () => void }) {
  const { t } = useT()
  return (
    <li className="relative">
      <ListRow
        name={name}
        tile={<DirectionGlyph direction="both" />}
        badges={<Badge tone="neutral">{t('edit.unsaved')}</Badge>}
        onClick={onOpen}
        style={hueVars(hueIndex) as CSSProperties}
        className="glim-hue glim-tint"
      />
    </li>
  )
}

/** The order and the filter somebody set for the list, kept in this browser as the folded groups are. */
function useListLook(): [ListLook, (next: ListLook) => void] {
  const KEY = 'arrowloop.jobList'
  const [look, setLook] = useState<ListLook>(() => {
    try {
      return readLook(localStorage.getItem(KEY))
    } catch {
      return PLAIN_LOOK
    }
  })
  function change(next: ListLook) {
    setLook(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // A browser that keeps nothing still sorts and filters for this visit.
    }
  }
  return [look, change]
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
