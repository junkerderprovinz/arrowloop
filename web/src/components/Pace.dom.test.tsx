// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { RunEvent } from '../lib/api'
import { setSpeedUnit } from '../lib/speedUnit'
import { Pace } from './Pace'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('the pace of a run', () => {
  it('changes its unit at once with the choice in the settings', () => {
    render(<Pace event={{ phase: 'progress', done: 1, total: 4 } as RunEvent} speed={10 * 1024 * 1024} />)
    expect(screen.getByText('10 MB/s')).toBeTruthy()
    act(() => setSpeedUnit('bits'))
    expect(screen.getByText('84 Mbit/s')).toBeTruthy()
  })
})
