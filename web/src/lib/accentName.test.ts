import { describe, expect, it } from 'vitest'

import { accentName } from './accentName'
import { ACCENTS } from './appearance'
import { de, en, type TranslationKey } from './i18n.data'

const tIn = (table: Record<string, string>) => (key: TranslationKey) => table[key] ?? key

describe('an accent swatch', () => {
  it("is named in the reader's language", () => {
    expect(ACCENTS.map((a) => accentName(tIn(de), a))).toEqual(['Sonnenblume', 'Blau', 'Grün', 'Rot', 'Lila', 'Orange', 'Petrol', 'Magenta'])
  })

  it('keeps the preset names in English', () => {
    expect(ACCENTS.map((a) => accentName(tIn(en), a))).toEqual(ACCENTS.map((a) => a.name))
  })
})
