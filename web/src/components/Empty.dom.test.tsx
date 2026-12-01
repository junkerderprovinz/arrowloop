// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { IconTrash } from './glyphs'
import { Empty } from './Shell'

afterEach(cleanup)

describe('an empty list', () => {
  it("stands as GlimStone's empty state, the page glyph in its well over the words", () => {
    const { container } = render(<Empty glyph={<IconTrash />}>The trash is empty.</Empty>)
    const empty = container.querySelector('[data-glim="EmptyState"]') as HTMLElement
    expect(empty.classList.contains('glim-empty')).toBe(true)
    expect(empty.classList.contains('glim-card')).toBe(false)
    expect(empty.querySelector('.glim-empty-glyph svg')).toBeTruthy()
    expect(empty.querySelector('.glim-empty-title')?.textContent).toBe('The trash is empty.')
  })

  it('holds the glyph and the title and nothing else, so every empty card looks alike', () => {
    const { container } = render(<Empty glyph={<IconTrash />}>The trash is empty.</Empty>)
    const empty = container.querySelector('[data-glim="EmptyState"]') as HTMLElement
    expect([...empty.children].map((c) => c.className)).toEqual(['glim-empty-glyph', 'glim-empty-title'])
  })

  it('shows a wait without a glyph, since nothing is known to be missing yet', () => {
    const { container } = render(<Empty>Working…</Empty>)
    expect(container.querySelector('.glim-empty-glyph')).toBeNull()
    expect(container.querySelector('.glim-empty-title')?.textContent).toBe('Working…')
  })
})
