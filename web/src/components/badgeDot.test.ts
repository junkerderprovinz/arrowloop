import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

// A badge says its status by its wash and ink alone, so a row of badges looks
// even whether a neutral one stands among them or not.

const src = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (file: string) => readFileSync(join(src, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

/** The badge and pill classes that some ::before rule in the sheet draws on. */
function drawnBefore(css: string): string[] {
  const found = new Set<string>()
  for (const [, selector, rule] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selector.includes('::before') || /content:\s*none/.test(rule)) continue
    const outside = selector.replace(/:not\([^)]*\)/g, '')
    for (const [name] of outside.matchAll(/\.glim-(?:badge|pill)--[\w-]+/g)) found.add(name)
  }
  return [...found]
}

describe('a status badge', () => {
  it('draws no dot before its words', () => {
    expect(drawnBefore(read('tokens.css'))).toEqual([])
    expect(drawnBefore(read('index.css'))).toEqual([])
  })
})
