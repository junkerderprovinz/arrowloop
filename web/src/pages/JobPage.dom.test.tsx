// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Finding } from '../lib/anomalies'
import type { Job, RawJob, Run } from '../lib/api'
import { GoTo } from '../lib/goTo'
import { en } from '../lib/i18n.data'
import { LiveJobs } from '../lib/live'
import type { JobLearning } from '../lib/anomalies'
import { ToastProvider } from '../lib/toast'

const pair = (): RawJob[] => [
  { name: 'photos', left: 'D:/Photos', right: 'nas:photos', state: 'state/photos.db' },
  { name: 'music', left: 'D:/Music', right: 'nas:music', state: 'state/music.db' },
]
const config = vi.fn(() => Promise.resolve({ jobs: pair() }))
const saveConfig = vi.fn((jobs: RawJob[]) => Promise.resolve({ jobs }))
const forgetJobState = vi.fn((_name: string) => Promise.resolve({}))

const learning = vi.fn(() => Promise.resolve([] as JobLearning[]))
const checkJob = vi.fn((_name: string) => Promise.resolve({ ok: true, findings: [] }))
const log = vi.fn(() => Promise.resolve([] as unknown[]))
const history = vi.fn(() => Promise.resolve([] as Run[]))

vi.mock('../lib/api', () => ({
  api: {
    capabilities: () => Promise.resolve({ window: false, version: 'test' }),
    config: () => config(),
    saveConfig: (jobs: RawJob[]) => saveConfig(jobs),
    settings: () => Promise.resolve({}),
    learning: () => learning(),
    volumes: () => Promise.resolve({ volumes: [] }),
    remotes: () => Promise.resolve({ remotes: [], backends: [] }),
    history: () => history(),
    log: () => log(),
    historyStats: () => Promise.reject(new Error('none')),
    forgetJobState: (name: string) => forgetJobState(name),
    checkJob: (name: string) => checkJob(name),
    verifyJob: () => Promise.resolve({ findings: [], truncated: false }),
    run: () => Promise.resolve({}),
    stopJob: () => Promise.resolve({ stopped: true }),
  },
}))

const { JobPage } = await import('./JobPage')
const { followSettings } = await import('../lib/anomalyModule')

globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
  unobserve() {}
} as unknown as typeof ResizeObserver
// jsdom does not lay out, so it has no scrolling to do either.
Element.prototype.scrollIntoView ??= () => undefined

function job(name: string): Job {
  const raw = pair().find((j) => j.name === name)!
  return {
    name, left: raw.left!, right: raw.right!, direction: 'both', schedule: '', watch: false,
    disabled: false, running: false, lastSuccess: null, recent: [],
  }
}

const went = vi.fn((_place: unknown) => undefined)
const saved = vi.fn()

function page(name = 'photos', conflicted: string[] = [], findings: Finding[] = []) {
  render(
    <ToastProvider>
      <GoTo.Provider value={went}>
        <LiveJobs.Provider
          value={{ jobs: [job('photos'), job('music')], findings, conflicted, progress: {}, speeds: {}, onSaved: saved }}
        >
          <JobPage name={name} />
        </LiveJobs.Provider>
      </GoTo.Provider>
    </ToastProvider>,
  )
}

async function openEditor() {
  fireEvent.click(await screen.findByRole('button', { name: 'More' }))
  fireEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Edit' }))
}

beforeEach(() => {
  config.mockImplementation(() => Promise.resolve({ jobs: pair() }))
  saveConfig.mockReset()
  saveConfig.mockImplementation((jobs: RawJob[]) => Promise.resolve({ jobs }))
  went.mockClear()
})
afterEach(cleanup)

describe('a job page', () => {
  it('opens with a flat head whose one filled button runs the job', async () => {
    page()
    expect(await screen.findByRole('heading', { level: 1, name: 'photos' })).toBeTruthy()
    await screen.findByRole('button', { name: 'More' })
    const filled = screen.getAllByRole('button').filter((b) => b.className.split(' ').includes('glim-btn--accent'))
    expect(filled.map((b) => b.textContent?.trim())).toEqual(['Run now'])
  })

  it('lines Back, More and Run now up in one box: one height, one corner, one glyph size', async () => {
    page()
    const back = await screen.findByRole('button', { name: 'Back' })
    const more = screen.getByRole('button', { name: 'More' })
    const run = screen.getByRole('button', { name: 'Run now' })
    for (const b of [back, more, run]) {
      expect(b.classList.contains('glim-btn-key'), b.getAttribute('aria-label') ?? '').toBe(true)
      expect(b.className).not.toMatch(/rounded-/)
    }
    expect(back.classList.contains('glim-glyph-only')).toBe(true)
    expect(more.classList.contains('glim-glyph-only')).toBe(true)
    expect(run.closest('.al-key-row')).toBe(back.closest('.al-key-row'))
    expect(run.closest('.al-key-row')).not.toBeNull()
  })

  it('says the run is stopping until it has stopped', async () => {
    render(
      <ToastProvider>
        <LiveJobs.Provider
          value={{ jobs: [{ ...job('photos'), running: true }], findings: [], conflicted: [], progress: {}, speeds: {}, onSaved: () => undefined }}
        >
          <JobPage name="photos" />
        </LiveJobs.Provider>
      </ToastProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel the run' }))
    const stopping = await screen.findByRole('button', { name: 'Stopping the run' })
    expect((stopping as HTMLButtonElement).disabled).toBe(true)
  })

  it('leads back to the jobs from its head', async () => {
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }))
    expect(went).toHaveBeenCalledWith({ tab: 'jobs', job: '' })
  })

  it('lays every file line out on the columns of its head, with no job column of its own', async () => {
    log.mockImplementation(() =>
      Promise.resolve([{ Run: 1, Job: 'photos', When: '2027-03-01T03:00:00Z', Seq: 0, Kind: 'copy', Side: 'right', Path: 'a/b.jpg', Note: '', Size: 18000 }]),
    )
    page()
    const row = (await screen.findByText('a/b.jpg')).closest('li') as HTMLElement
    expect([...row.children].map((c) => (c as HTMLElement).style.order)).toEqual(['0', '1', '2', '3'])
    expect(row.textContent).not.toContain('photos')
    log.mockImplementation(() => Promise.resolve([]))
  })

  it('lays every run out on the columns of its head, with the bytes it sent', async () => {
    const at = '2027-03-01T03:00:00Z'
    history.mockImplementation(() =>
      Promise.resolve([
        {
          ID: 1, Job: 'photos', Started: at, Finished: at, Copied: 3, Moved: 1, Trashed: 2, Conflicts: 0,
          DirsMade: 0, DirsRemoved: 0, Unchanged: 0, Skipped: 0, Err: '', Bytes: 1536,
        },
      ]),
    )
    page()
    const runs = (await screen.findByRole('heading', { level: 2, name: /^Runs/ })).parentElement as HTMLElement
    expect(within(runs).getByText('Transferred')).toBeTruthy()
    const cell = await within(runs).findByText('1.5 KB')
    const row = cell.closest('li') as HTMLElement
    expect([...row.children].map((c) => (c as HTMLElement).style.order)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8'])
    history.mockImplementation(() => Promise.resolve([]))
  })

  it('filters the files touched from the head of their list, with no buttons over it', async () => {
    page()
    expect(await screen.findByRole('heading', { level: 2, name: /^Files/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Filter by What happened' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Filter' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Search' })).toBeNull()
  })

  it('starts the check when the address asks for its card, then forgets the ask', async () => {
    window.history.replaceState(null, '', '/jobs/photos?card=check')
    page()
    await waitFor(() => expect(checkJob).toHaveBeenCalledWith('photos'))
    expect(window.location.search).toBe('')
    window.history.replaceState(null, '', '/')
  })

  it('has a card for each thing it does, none of them folded', async () => {
    page()
    for (const title of ['Runs', 'Files', 'Preview', 'Check', 'Duplicates']) {
      expect(await screen.findByRole('heading', { level: 2, name: new RegExp(`^${title}`) })).toBeTruthy()
    }
    expect(document.querySelector('[aria-expanded="false"]:not([aria-haspopup])')).toBeNull()
  })

  it('edits the job in a window that keeps its name while it is retyped', async () => {
    page()
    await openEditor()
    const window = await screen.findByRole('dialog', { name: 'Edit photos' })
    const name = within(window).getByDisplayValue('photos') as HTMLInputElement
    fireEvent.change(name, { target: { value: 'photosx' } })
    expect(screen.getByRole('dialog', { name: 'Edit photos' })).toBeTruthy()
    expect(name.value).toBe('photosx')
  })

  it('moves to the new address when the job is saved under a new name', async () => {
    window.history.replaceState(null, '', '/jobs/photos')
    const before = window.history.length
    page()
    await openEditor()
    const editor = await screen.findByRole('dialog', { name: 'Edit photos' })
    fireEvent.change(within(editor).getByDisplayValue('photos'), { target: { value: 'pictures' } })
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(window.location.pathname).toBe('/jobs/pictures'))
    expect(window.history.length).toBe(before)
    window.history.replaceState(null, '', '/')
  })

  it('puts the entry back when the edit is cancelled', async () => {
    page()
    await openEditor()
    const window = await screen.findByRole('dialog', { name: 'Edit photos' })
    fireEvent.change(within(window).getByDisplayValue('nas:photos'), { target: { value: 'nas:elsewhere' } })
    fireEvent.click(within(window).getByRole('button', { name: 'Cancel' }))
    await openEditor()
    expect(within(await screen.findByRole('dialog')).getByDisplayValue('nas:photos')).toBeTruthy()
  })

  it('keeps Run now in view and everything else in More, Remove last and plain', async () => {
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'More' }))
    const menu = await screen.findByRole('menu')
    const entries = within(menu).getAllByRole('menuitem')
    expect(entries.map((m) => m.textContent)).toEqual(['Pause', 'Edit', 'Duplicate', "Open this job's trash", 'Remove'])
    expect(entries.at(-1)!.className).not.toMatch(/statusFail|text-red|border-t/)
    expect(menu.querySelector('[role="separator"], hr')).toBeNull()
    expect(entries[0]!.getAttribute('data-tip')).toBe(en['jobs.pauseHint'])
    for (const name of ['Pause', 'Edit']) expect(screen.queryByRole('button', { name })).toBeNull()
  })

  it('pauses the job from More', async () => {
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'More' }))
    fireEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Pause' }))
    await waitFor(() => expect(saveConfig).toHaveBeenCalled())
    expect(saveConfig.mock.calls[0][0][0]).toEqual(expect.objectContaining({ name: 'photos', disabled: true }))
  })

  it('removes only this job from More and goes back to the list', async () => {
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'More' }))
    fireEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Remove' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete it' }))
    await waitFor(() => expect(saveConfig).toHaveBeenCalled())
    expect(saveConfig.mock.calls[0][0]).toEqual([pair()[1]])
    await waitFor(() => expect(went).toHaveBeenCalledWith({ tab: 'jobs', job: '' }))
  })

  it('names a waiting conflict in its head and leads to it', async () => {
    page('photos', ['photos'])
    fireEvent.click(await screen.findByRole('button', { name: 'Conflict waiting' }))
    expect(went).toHaveBeenCalledWith({ tab: 'conflicts', job: 'photos' })
  })

  it('says why the last run failed at the top of the runs', async () => {
    const at = '2027-03-01T03:00:00Z'
    const refused: Run = {
      ID: 1, Job: 'photos', Started: at, Finished: at, Copied: 0, Moved: 0, Trashed: 0, Conflicts: 0,
      DirsMade: 0, DirsRemoved: 0, Unchanged: 0, Skipped: 0, Err: 'x509: certificate signed by unknown authority',
      Failure: { code: 'certificateUntrusted' },
    }
    const shown = (recent: Run[]) =>
      render(
        <ToastProvider>
          <LiveJobs.Provider
            value={{ jobs: [{ ...job('photos'), recent }], findings: [], conflicted: [], progress: {}, speeds: {}, onSaved: () => undefined }}
          >
            <JobPage name="photos" />
          </LiveJobs.Provider>
        </ToastProvider>,
      )

    shown([refused])
    const runs = (await screen.findByRole('heading', { level: 2, name: /^Runs/ })).parentElement as HTMLElement
    const why = within(runs).getByText(en['failure.certificateUntrusted'])
    expect(why.closest('.bg-statusFailBg')).toBe(runs.children[1])
    cleanup()

    shown([{ ...refused, Err: '', Failure: undefined }, refused])
    await screen.findByRole('heading', { level: 2, name: /^Runs/ })
    expect(screen.queryByText(en['failure.certificateUntrusted'])).toBeNull()
  })

  it('says so when no job has the name', async () => {
    page('films')
    expect(await screen.findByText('There is no job by this name.')).toBeTruthy()
  })

  it('shows the global brakes locked until one is overridden, then writes it into the entry', async () => {
    page()
    const [brake] = await screen.findAllByRole('button', { name: 'Override' })
    fireEvent.click(brake!)
    await waitFor(() => expect(saveConfig).toHaveBeenCalled())
    const written = saveConfig.mock.calls[0][0].find((j) => j.name === 'photos')
    expect(written?.brakePercent).toBe(50)
    expect(written?.changePercent).toBeUndefined()
    expect(saveConfig.mock.calls[0][0].find((j) => j.name === 'music')?.brakePercent).toBeUndefined()
  })

  it('gives an own brake back to the default only after asking', async () => {
    config.mockImplementation(() => Promise.resolve({ jobs: [{ ...pair()[0]!, brakePercent: 20 }, pair()[1]!] }))
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'Use the default' }))
    expect(saveConfig).not.toHaveBeenCalled()
    const ask = await screen.findByRole('dialog', { name: 'Use the default?' })
    expect(ask.textContent).toContain('currently 50 %')
    fireEvent.click(within(ask).getByRole('button', { name: 'Use the default' }))
    await waitFor(() => expect(saveConfig).toHaveBeenCalled())
    expect(saveConfig.mock.calls[0][0].find((j) => j.name === 'photos')).not.toHaveProperty('brakePercent', 20)
    expect(saveConfig.mock.calls[0][0].find((j) => j.name === 'photos')?.brakePercent).toBeUndefined()
  })

  it('holds every setting with a global value while the switch is on, and lets go once it is off', async () => {
    page()
    await openEditor()
    const editor = await screen.findByRole('dialog')
    const follow = within(editor).getByRole('switch', { name: en['edit.useGlobal'] })
    expect(follow.getAttribute('aria-checked')).toBe('true')
    const kinds = within(editor).getByRole('tablist', { name: 'Schedule' })
    expect(within(kinds).getByRole('tab', { name: 'Manual' }).getAttribute('aria-selected')).toBe('true')
    expect(kinds.closest('[inert]')).not.toBeNull()
    expect(within(kinds.closest('[data-held]') as HTMLElement).getByText('global')).toBeTruthy()
    expect(within(editor).getByRole('switch', { name: 'Keep a trash on each side' }).closest('[inert]')).toBeNull()

    fireEvent.click(follow)
    const own = within(editor).getByRole('tablist', { name: 'Schedule' })
    expect(own.closest('[inert]')).toBeNull()
    expect(editor.querySelector('[data-held]')).toBeNull()
    fireEvent.click(within(own).getByRole('tab', { name: 'Every day' }))
    expect(within(own).getByRole('tab', { name: 'Every day' }).getAttribute('aria-selected')).toBe('true')
    expect(within(editor).getByRole('group', { name: 'At' })).toBeTruthy()
  })

  it('writes the values in force as the job\'s own when the switch goes off', async () => {
    page()
    await openEditor()
    const editor = await screen.findByRole('dialog')
    fireEvent.click(within(editor).getByRole('switch', { name: en['edit.useGlobal'] }))
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saveConfig).toHaveBeenCalled())
    const written = saveConfig.mock.calls[0][0].find((j) => j.name === 'photos')
    expect(written).toMatchObject({ direction: 'both', mode: 'sync', schedule: '', quietPeriod: '5s', emptyDirs: false, metadata: false })
  })

  it('opens with the switch off for a job that already has a value of its own', async () => {
    config.mockImplementation(() => Promise.resolve({ jobs: [{ ...pair()[0]!, metadata: true }, pair()[1]!] }))
    page()
    await openEditor()
    const editor = await screen.findByRole('dialog')
    expect(within(editor).getByRole('switch', { name: en['edit.useGlobal'] }).getAttribute('aria-checked')).toBe('false')
    expect(editor.querySelector('[data-held]')).toBeNull()
  })

  it('drops the job\'s own values when the switch is turned on, without asking', async () => {
    config.mockImplementation(() =>
      Promise.resolve({ jobs: [{ ...pair()[0]!, schedule: '0 3 * * *', metadata: true, newerWins: true }, pair()[1]!] }),
    )
    page()
    await openEditor()
    const editor = await screen.findByRole('dialog')
    fireEvent.click(within(editor).getByRole('switch', { name: en['edit.useGlobal'] }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saveConfig).toHaveBeenCalled())
    const written = saveConfig.mock.calls[0][0].find((j) => j.name === 'photos')
    expect(written?.schedule).toBeUndefined()
    expect(written?.metadata).toBeUndefined()
    expect(written?.newerWins).toBe(true)
  })

  it('wiggles the switch each time somebody reaches for a held field', async () => {
    page()
    await openEditor()
    const editor = await screen.findByRole('dialog')
    const nudged = () => editor.querySelector('[data-new="use-global"]')?.getAttribute('data-nudged')
    expect(nudged()).toBeNull()
    const [held] = editor.querySelectorAll<HTMLElement>('[data-held]')
    fireEvent.click(held!)
    expect(nudged()).toBe('1')
    expect(editor.querySelector('[data-new="use-global"]')?.className).toContain('al-nudge')
    fireEvent.focus(held!)
    expect(nudged()).toBe('2')
  })

  it('stacks the two sides and turns the arrow once the window is narrow', async () => {
    const real = globalThis.ResizeObserver
    let width = 900
    globalThis.ResizeObserver = class {
      constructor(private report: ResizeObserverCallback) {}
      observe() {
        this.report([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver)
      }
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver
    try {
      page()
      await openEditor()
      let way = (await screen.findByRole('dialog')).querySelector('[data-new="job-window"]') as HTMLElement
      expect(way.hasAttribute('data-stacked')).toBe(false)
      expect(way.querySelector('[data-turned]')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      width = 500
      await openEditor()
      way = (await screen.findByRole('dialog')).querySelector('[data-new="job-window"]') as HTMLElement
      expect(way.hasAttribute('data-stacked')).toBe(true)
      expect(way.querySelector('[data-turned]')).not.toBeNull()
    } finally {
      globalThis.ResizeObserver = real
    }
  })

  it('answers a held run on the page while the anomaly notes are off', async () => {
    const held: Finding = { id: 'f1', job: 'photos', kind: 'delete', severity: 'critical', held: true, since: '2027-03-01T03:00:00Z', seen: '', open: true }
    followSettings({ anomalies: { off: true } })
    page('photos', [], [held])
    const card = (await screen.findByText('This run would delete 0 of 0 files (0 %, limit 0 %).')).closest('li') as HTMLElement
    expect(within(card).getByRole('button', { name: 'Take back' })).toBeTruthy()
    expect(within(card).queryByRole('button', { name: 'Open job' })).toBeNull()
    const filled = screen.getAllByRole('button').filter((b) => b.className.split(' ').includes('glim-btn--accent'))
    expect(filled.map((b) => b.textContent?.trim())).toEqual(['Run now'])
    followSettings({})
  })

  it('says what a run usually does once the job is learned', async () => {
    learning.mockImplementation(() =>
      Promise.resolve([
        {
          job: 'photos',
          runs: 12,
          usual: [
            { figure: 'deleted', low: 0, high: 6 },
            { figure: 'duration', low: 45, high: 150 },
          ],
        },
      ] as JobLearning[]),
    )
    page()
    expect(await screen.findByText('Files deleted per run: 0 to 6')).toBeTruthy()
    expect(screen.getByText('Time per run: 45 s to 3 min')).toBeTruthy()
    learning.mockImplementation(() => Promise.resolve([]))
  })

  it('shows no usual ranges while the job is still learning', async () => {
    learning.mockImplementation(() => Promise.resolve([{ job: 'photos', runs: 3 }]))
    page()
    await screen.findByRole('heading', { level: 1, name: 'photos' })
    await waitFor(() => expect(learning).toHaveBeenCalled())
    expect(screen.queryByText('Usual run')).toBeNull()
    learning.mockImplementation(() => Promise.resolve([]))
  })
})

describe('Run now on a job page', () => {
  it('asks for the jobs again once the engine has taken the run', async () => {
    saved.mockClear()
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'Run now' }))
    await waitFor(() => expect(saved).toHaveBeenCalled())
  })
})

describe('the minimum age in the job editor', () => {
  async function editor(own: Partial<RawJob>) {
    config.mockImplementation(() => Promise.resolve({ jobs: [{ ...pair()[0]!, ...own }, pair()[1]!] }))
    page()
    await openEditor()
    return screen.findByRole('dialog')
  }

  async function written() {
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saveConfig).toHaveBeenCalled())
    return saveConfig.mock.calls[0][0].find((j) => j.name === 'photos')
  }

  it('writes the days picked for a one-way job', async () => {
    const dialog = await editor({ direction: 'leftToRight', mode: 'move' })
    const ages = within(dialog).getByRole('tablist', { name: en['edit.minAge'] })
    fireEvent.click(within(ages).getByRole('tab', { name: en['edit.minAge.days'].replace('{days}', '30') }))
    expect((await written())?.minAgeDays).toBe(30)
  })

  it('takes any number of days as a custom age', async () => {
    const dialog = await editor({ direction: 'leftToRight', minAgeDays: 45 })
    const ages = within(dialog).getByRole('tablist', { name: en['edit.minAge'] })
    expect(within(ages).getByRole('tab', { name: en['edit.minAge.custom'] }).getAttribute('aria-selected')).toBe('true')
    fireEvent.change(within(dialog).getByRole('spinbutton', { name: en['edit.minAgeUnit'] }), { target: { value: '90' } })
    expect((await written())?.minAgeDays).toBe(90)
  })

  it('is not offered to a job that runs both ways', async () => {
    const dialog = await editor({ direction: 'both' })
    expect(within(dialog).queryByRole('tablist', { name: en['edit.minAge'] })).toBeNull()
  })

  it('goes when the job is turned to run both ways', async () => {
    const dialog = await editor({ direction: 'rightToLeft', minAgeDays: 30 })
    fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(`^${en['direction.label']}:`) }))
    expect(within(dialog).queryByRole('tablist', { name: en['edit.minAge'] })).toBeNull()
    expect((await written())?.minAgeDays).toBeUndefined()
  })
})
