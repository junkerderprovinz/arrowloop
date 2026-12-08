import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

// GlimStone puts a dot before the words of a status badge or pill and none on
// a neutral one. In ArrowLoop the wash and the ink carry the status on every
// badge, so a row of them looks even.

const src = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (file: string) => readFileSync(join(src, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

/** The badge and pill classes of every ::before rule in the sheet whose body matches. */
function beforeClasses(css: string, body: RegExp): Set<string> {
  const found = new Set<string>()
  for (const [, selector, rule] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selector.includes('::before') || !body.test(rule)) continue
    const outside = selector.replace(/:not\([^)]*\)/g, '')
    for (const [name] of outside.matchAll(/\.glim-(?:badge|pill)--[\w-]+/g)) found.add(name)
  }
  return found
}

describe('a status badge', () => {
  it('draws no dot before its words', () => {
    const dotted = beforeClasses(read('tokens.css'), /var\(--status-dot\)/)
    expect(dotted.size).toBeGreaterThan(0)
    const cleared = beforeClasses(read('index.css'), /content:\s*none/)
    expect([...dotted].filter((name) => !cleared.has(name))).toEqual([])
  })
})
