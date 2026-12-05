// @vitest-environment jsdom
// The crypto window draws the chosen network's address as a QR code and every
// coin with its mark, both from GlimStone.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CryptoDonate } from './CryptoDonate'
import { CRYPTO_COINS } from '../lib/donate'

afterEach(cleanup)

function qrPath(): string {
  return document.querySelector('svg.glim-give-qr path')?.getAttribute('d') ?? ''
}

describe('the crypto window', () => {
  it('shows a QR code for the chosen network and redraws it for the next', async () => {
    render(<CryptoDonate onClose={() => {}} />)
    const first = qrPath()
    expect(first).not.toBe('')

    await act(async () => {
      fireEvent.click(screen.getByRole('option', { name: 'ETH, Ethereum' }))
    })
    const eth = qrPath()
    expect(eth).not.toBe('')
    expect(eth).not.toBe(first)
  })

  it('gives every coin its mark, named by its ticker first', () => {
    render(<CryptoDonate onClose={() => {}} />)
    for (const c of CRYPTO_COINS) {
      const tile = screen.getByRole('option', { name: `${c.symbol}, ${c.name}` })
      expect(tile.querySelector('[data-glim="BrandMark"] svg'), c.id).not.toBeNull()
    }
  })
})
