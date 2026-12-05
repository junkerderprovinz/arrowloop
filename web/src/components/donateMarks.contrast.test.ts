import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const marks = readFileSync(join(here, 'donateMarks.tsx'), 'utf8')

describe('give button marks', () => {
  it('leaves the two button marks monochrome', () => {
    // They take the label's ink on a filled button, where PayPal's own navy
    // would measure 1.03.
    for (const name of ['IconPayPal', 'IconBuyMeACoffee']) {
      const body = marks.slice(marks.indexOf(`export function ${name}`))
      expect(body.slice(0, body.indexOf('\n}')), name).not.toMatch(/#[0-9a-fA-F]{6}/)
    }
  })
})
