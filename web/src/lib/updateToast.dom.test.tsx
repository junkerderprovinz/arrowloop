// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { ToastProvider } from './toast'

let ready: (version: string) => void = () => undefined
const restart = vi.fn(() => Promise.resolve({ restarting: true }))

vi.mock('./desk', async (actual) => ({
  ...(await actual<typeof import('./desk')>()),
  onUpdateReady: (callback: (version: string) => void) => {
    ready = callback
    return () => {}
  },
}))
vi.mock('./api', async (actual) => ({
  ...(await actual<typeof import('./api')>()),
  api: { restart: () => restart() },
}))

const { useUpdateReadyToast } = await import('./updateToast')

function Host() {
  useUpdateReadyToast()
  return null
}

afterEach(cleanup)

it('offers to restart into the version the desktop app has put in place', async () => {
  render(
    <ToastProvider>
      <Host />
    </ToastProvider>,
  )
  act(() => ready('v3.0.2'))

  expect(await screen.findByText(/ArrowLoop 3\.0\.2 is downloaded/)).toBeTruthy()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Restart now' }))
  })
  expect(restart).toHaveBeenCalledTimes(1)
})
