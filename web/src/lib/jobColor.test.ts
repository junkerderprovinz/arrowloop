import { describe, expect, it } from 'vitest'

import { chosenColor } from './jobColor'

describe('the colour of a job or a group', () => {
  it('takes a palette colour from its place in the row palette', () => {
    expect(chosenColor('teal')).toMatchObject({ '--item-hue': 'var(--rb-4)' })
  })

  it('carries a mixed colour with an ink that reads on it', () => {
    expect(chosenColor('#FFEE00')).toMatchObject({ '--item-hue': '#ffee00', '--item-hue-raised': '#ffee00', '--item-hue-ink': '#161616' })
    expect(chosenColor('#102030')).toMatchObject({ '--item-hue-ink': '#FFFFFF' })
  })

  it('has none without a colour or with one nobody knows', () => {
    expect(chosenColor(undefined)).toBeUndefined()
    expect(chosenColor('beige')).toBeUndefined()
  })
})
