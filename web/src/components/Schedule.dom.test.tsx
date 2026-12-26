// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { en } from '../lib/i18n'
import { ScheduleDetails, useSchedule } from './Schedule'

afterEach(cleanup)

const change = vi.fn()

function Interval({ value }: { value: string }) {
  return <ScheduleDetails editor={useSchedule({ value, onChange: change })} />
}

it('names the cron field on the line it stands on, as the other kinds do', () => {
  render(<Interval value="*/7 1-5 * * *" />)
  const field = screen.getByRole<HTMLInputElement>('textbox', { name: en['schedule.cron'] })
  const row = field.closest('[data-glim="FieldRow"]')
  expect(field.value).toBe('*/7 1-5 * * *')
  expect(row?.textContent).toContain(en['schedule.cron'])
})

it('writes the interval from one field that holds its number and its unit', () => {
  render(<Interval value="@every 2h" />)
  const count = screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Every' })
  expect(count.value).toBe('2')
  expect(count.closest('.glim-unit-field')?.contains(screen.getByRole('combobox', { name: /Unit/ }))).toBe(true)

  fireEvent.change(count, { target: { value: '6' } })
  expect(change).toHaveBeenLastCalledWith({ schedule: '@every 6h' })
  change.mockClear()
  fireEvent.change(count, { target: { value: '0' } })
  expect(change).not.toHaveBeenCalled()
})
