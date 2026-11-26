import { act, fireEvent, screen, within } from '@testing-library/react'

/** Opens the GlimStone select called `label` inside `scope` and clicks `option`, as a mouse does. */
export async function pick(scope: HTMLElement, label: string | RegExp, option: string | RegExp): Promise<void> {
  fireEvent.click(within(scope).getByRole('combobox', { name: label }))
  const row = await screen.findByRole('option', { name: option })
  await act(async () => {
    fireEvent.click(row)
  })
}
