// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RawJob } from '../lib/api'
import { en } from '../lib/i18n'
import { JobForm } from './Editor'

afterEach(cleanup)

const photos: RawJob = { id: 'photos', name: 'Photos', left: '/photos', right: '/backup/photos', state: 'photos.db', group: 'home' }

function form(job: RawJob = photos) {
  render(<JobForm job={job} sides={<p>sides</p>} others={[]} groups={[{ id: 'home', name: 'Home' }]} remotes={[]} added={false} patch={vi.fn()} />)
}

/** Whether `a` stands before `b` in the page. */
const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

const card = (title: string) => document.querySelector(`[data-glim="SubCard"][data-glim-title="${title}"]`) as HTMLElement | null

/** The sections under the job card that open on their own, by their labels, in their order. */
const FOLDS = [
  en['edit.whatToSync'],
  en['edit.how'],
  en['edit.foldConflicts'],
  en['edit.foldTiming'],
]

/** The body a fold opens, found through the button that opens it. */
const fold = (label: string) => {
  const button = screen.getByRole('button', { name: label })
  return document.getElementById(button.getAttribute('aria-controls')!) as HTMLElement
}

describe('the job part of the window', () => {
  it('holds the name, the group, the colour, the sides, the mode and the schedule in that order, ahead of the sections', () => {
    form({ ...photos, direction: 'leftToRight' })
    const name = screen.getByRole('textbox', { name: en['edit.name'] })
    const group = screen.getByRole('combobox', { name: en['edit.group'] })
    const colour = screen.getByRole('radiogroup', { name: en['edit.color'] })
    const sides = screen.getByText('sides')
    const mode = screen.getByRole('tablist', { name: en['mode.label'] })
    const when = screen.getByRole('tablist', { name: en['edit.schedule'] })
    const first = screen.getByRole('button', { name: en['edit.whatToSync'] })
    for (const [a, b] of [
      [name, group],
      [group, colour],
      [colour, sides],
      [sides, mode],
      [mode, when],
      [when, first],
    ]) {
      expect(before(a, b)).toBe(true)
    }
  })

  it('asks a job that runs both ways for no mode', () => {
    form()
    expect(screen.queryByRole('tablist', { name: en['mode.label'] })).toBeNull()
  })

  it('offers a colour once the job is in a group', () => {
    const { rerender } = render(<JobForm job={{ ...photos, group: undefined }} remotes={[]} added={false} patch={vi.fn()} />)
    expect(screen.queryByRole('radiogroup', { name: en['edit.color'] })).toBeNull()
    rerender(<JobForm job={photos} remotes={[]} added={false} patch={vi.fn()} />)
    expect(screen.getByRole('radiogroup', { name: en['edit.color'] })).toBeTruthy()
  })

  it('keeps the colour of a job without a group in reach until the window closes', () => {
    const alone = { ...photos, group: undefined }
    const { rerender } = render(<JobForm job={{ ...alone, color: 'teal' }} remotes={[]} added={false} patch={vi.fn()} />)
    rerender(<JobForm job={alone} remotes={[]} added={false} patch={vi.fn()} />)
    expect(screen.getByRole('radiogroup', { name: en['edit.color'] })).toBeTruthy()
  })

  it('draws no line between itself and the sections under it', () => {
    form()
    const first = screen.getByRole('button', { name: en['edit.whatToSync'] })
    for (let at: HTMLElement | null = first; at; at = at.parentElement) expect(at.classList.contains('al-job-advanced')).toBe(false)
  })

  it('leaves no card of its own for where the job stands in the list', () => {
    form()
    expect(card('In the list')).toBeNull()
  })
})

describe('the sections under the job card', () => {
  it('stand in their own folds instead of one "Advanced", in the order of what they hold', () => {
    form()
    expect(screen.queryByRole('button', { name: en['edit.advanced'] })).toBeNull()
    expect(screen.queryByRole('button', { name: en['edit.cardSync'] })).toBeNull()
    const folds = FOLDS.map((label) => screen.getByRole('button', { name: label }))
    for (let i = 1; i < folds.length; i++) expect(before(folds[i - 1]!, folds[i]!)).toBe(true)
  })

  it('are all shut for a new job and all open for a saved one', () => {
    const { unmount } = render(<JobForm job={photos} remotes={[]} added patch={vi.fn()} />)
    for (const label of FOLDS) expect(screen.getByRole('button', { name: label }).getAttribute('aria-expanded')).toBe('false')
    unmount()
    form()
    for (const label of FOLDS) expect(screen.getByRole('button', { name: label }).getAttribute('aria-expanded')).toBe('true')
  })

  it('open one at a time, leaving the others as they are', async () => {
    render(<JobForm job={photos} remotes={[]} added patch={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: en['edit.foldTiming'] }))
    await waitFor(() => expect(screen.getByRole('button', { name: en['edit.foldTiming'] }).getAttribute('aria-expanded')).toBe('true'))
    for (const label of FOLDS.filter((l) => l !== en['edit.foldTiming'])) {
      expect(screen.getByRole('button', { name: label }).getAttribute('aria-expanded')).toBe('false')
    }
  })

  it('show what is synced as a box for the inclusions and one for the exclusions, each with its lists and its own patterns', () => {
    form()
    const what = fold(en['edit.whatToSync'])
    const titles = Array.from(what.querySelectorAll('[data-glim="SubCard"]'), (c) => c.getAttribute('data-glim-title'))
    expect(titles).toEqual([en['edit.inclusions'], en['edit.exclude'], null])
    const inclusions = what.querySelector(`[data-glim-title="${en['edit.inclusions']}"]`) as HTMLElement
    const exclusions = what.querySelector(`[data-glim-title="${en['edit.exclude']}"]`) as HTMLElement
    expect(within(inclusions).getByText(en['edit.ownInclude'])).toBeTruthy()
    expect(within(exclusions).getByText(en['edit.ownExclude'])).toBeTruthy()
    expect(within(inclusions).queryByText(en['edit.ownExclude'])).toBeNull()
  })

  it.each([
    ['edit.whatToSync', ['edit.inclusions', 'edit.exclude', 'edit.emptyDirs', 'edit.metadata', 'edit.links']],
    ['edit.how', ['engine.compareBy', 'edit.ignoreDenied', 'engine.transfers', 'edit.reconnectFor', 'edit.checkAfterRun']],
    ['edit.foldConflicts', ['edit.newerWins', 'edit.trash']],
    ['edit.foldTiming', ['edit.quietPeriod', 'edit.runAtStart', 'edit.then']],
  ] as const)('keep under %s what belongs there, in that order', (label, fields) => {
    form()
    const part = fold(en[label])
    const at = fields.map((field) => within(part).getAllByText(en[field])[0]!)
    for (let i = 1; i < at.length; i++) expect(before(at[i - 1]!, at[i]!), fields[i]).toBe(true)
  })

  it('ask a job with a source how old a file must be, under conflicts and deleting', () => {
    render(<JobForm job={{ ...photos, direction: 'leftToRight' }} remotes={[]} added={false} patch={vi.fn()} />)
    const part = fold(en['edit.foldConflicts'])
    expect(within(part).getAllByText(en['edit.minAge']).length).toBeGreaterThan(0)
  })

  it('hold everything an open section shows on a ground of its own, so it is clear where the section starts and ends', () => {
    form()
    for (const label of FOLDS) {
      const part = fold(label)
      const controls = part.querySelectorAll('input, textarea, button, [role="switch"], [role="combobox"]')
      expect(controls.length).toBeGreaterThan(0)
      for (const control of controls) {
        const ground = control.closest('[data-glim="SubCard"]')
        expect(ground && part.contains(ground), `${label}: ${control.outerHTML.slice(0, 80)}`).toBe(true)
      }
    }
  })

  it('show no field for the letter case and the state file', () => {
    render(<JobForm job={{ ...photos, foldCase: true }} remotes={[]} added={false} patch={vi.fn()} />)
    expect(screen.queryByDisplayValue('photos.db')).toBeNull()
    expect(screen.queryByText('Upper and lower case in names')).toBeNull()
  })
})
