import { expect, it } from 'vitest'

import { otherAddress } from './addressFormsForTests'
import { allLocales } from './localesForTests'

it('speaks to the reader in one form of address per language', () => {
  const mixed = Object.entries(allLocales).flatMap(([lang, table]) =>
    Object.entries(table).flatMap(([key, text]) => {
      const words = otherAddress(lang, text)
      return words.length ? [`${lang} ${key}: ${words.join(', ')}`] : []
    }),
  )
  expect(mixed).toEqual([])
})
