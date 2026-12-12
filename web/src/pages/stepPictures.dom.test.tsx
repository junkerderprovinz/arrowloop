// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { Translate } from '../lib/i18n'
import { StepPicture as PairingPicture } from './settings/pairing/pairingArt'
import { StepPicture as WelcomePicture } from './welcomeArt'

const t = ((key: string) => key) as Translate

afterEach(cleanup)

const pictures = [
  ['welcome', WelcomePicture],
  ['pairing', PairingPicture],
] as const

/** The depth a layer comes from, read off its al-z class. */
function depth(layer: Element): number {
  const z = [...layer.classList].find((c) => /^al-z\d$/.test(c))
  return z ? Number(z.slice(4)) : Number.NaN
}

describe.each(pictures)('the %s step pictures', (_, Picture) => {
  it.each([1, 2, 3] as const)('come together from depth layers on card %i', (step) => {
    const { container } = render(<Picture step={step} t={t} />)
    const svg = container.querySelector('svg.al-scene-pic')
    expect(svg?.classList).toContain('al-depth')
    const parts = [...(svg?.children ?? [])]
    expect(parts.length).toBeGreaterThan(1)
    for (const part of parts) {
      expect(part.classList, part.outerHTML.slice(0, 80)).toContain('al-depth-layer')
      expect(depth(part)).toBeGreaterThan(0)
    }
    expect(new Set(parts.map(depth)).size).toBeGreaterThan(1)
  })

  it('end the scene with glints around the badge instead of confetti', () => {
    const { container } = render(<Picture step={3} t={t} />)
    expect(container.querySelectorAll('.al-scene-confetti')).toHaveLength(0)
    expect(container.querySelectorAll('.al-scene-badge .al-depth-glint').length).toBeGreaterThanOrEqual(3)
  })
})

describe('the welcome sync picture', () => {
  it('draws each folder as a back, its sheets and a front, each nearer than the last', () => {
    const { container } = render(<WelcomePicture step={3} t={t} />)
    const folders = container.querySelectorAll('[data-art="folder"]')
    expect(folders).toHaveLength(2)
    for (const folder of folders) {
      const z = ['back', 'sheets', 'front'].map((part) => depth(folder.querySelector(`[data-part="${part}"]`) as Element))
      expect(z.every(Number.isFinite)).toBe(true)
      expect(z).toEqual([...z].sort((a, b) => a - b))
      expect(new Set(z).size).toBe(3)
    }
  })

  it('paints the folders with the theme, never a fixed colour', () => {
    const { container } = render(<WelcomePicture step={3} t={t} />)
    for (const shape of container.querySelectorAll('[data-art="folder"] :is(path, rect, polygon)')) {
      expect(shape.getAttribute('fill')).toBeNull()
    }
  })
})
