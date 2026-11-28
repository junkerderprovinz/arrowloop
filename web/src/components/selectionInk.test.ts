import { readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

// GlimStone rule 3: a chosen row, tile or segment keeps its words and glyph
// in the text colour on the accent's tint, which the colour engine makes
// strong enough to hold 4.5:1. An accent ink of its own on the tint would
// fall short of that for a pale accent.

const here = dirname(fileURLToPath(import.meta.url))
const src = join(here, '..')

const INK = /--accent-select-(?:ink|glyph)(?![\w-])|accentSelectInks/

function sourceFiles(dir: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) found.push(...sourceFiles(path))
    // tokens.css is GlimStone's and still defines the old names for others,
    // and deprecated.ts lists them.
    else if (/\.(tsx?|css)$/.test(entry) && !entry.endsWith('.test.ts') && entry !== 'tokens.css' && entry !== 'deprecated.ts') found.push(path)
  }
  return found
}

describe('a selection', () => {
  it('takes no accent ink of its own', () => {
    const files = sourceFiles(src)
    expect(files.length).toBeGreaterThan(20)
    const hits = files.filter((path) => INK.test(readFileSync(path, 'utf8'))).map((path) => path.slice(src.length + 1))
    expect(hits).toEqual([])
  })
})
