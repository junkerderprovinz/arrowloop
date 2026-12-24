import { describe, expect, it } from 'vitest'

import { fileOn } from './planSides'

const version = (path: string) => ({ path, size: 1, mod: '2026-01-01T10:00:00Z' })

describe('what each side of a planned change holds before the run', () => {
  it('is the version the engine read there', () => {
    const action = { path: 'a.txt', kind: 'copy', from: 'left', to: 'right', left: version('A.txt'), right: version('a.txt') }
    expect(fileOn(action, 'left')).toEqual({ path: 'A.txt', version: action.left })
    expect(fileOn(action, 'right')).toEqual({ path: 'a.txt', version: action.right })
  })

  it('is nothing where a new file still has to arrive', () => {
    expect(fileOn({ path: 'a.txt', kind: 'copy', from: 'left', to: 'right', left: version('a.txt') }, 'right')).toBeUndefined()
  })

  it('is the old name where a rename still has to happen', () => {
    const action = { path: 'b.txt', kind: 'move', from: 'a.txt', to: 'b.txt', side: 'right', left: version('b.txt') }
    expect(fileOn(action, 'right')).toEqual({ path: 'a.txt' })
  })

  it('is known from the way of the change where the engine sent no version, as for folders', () => {
    expect(fileOn({ path: 'new', kind: 'mkdir', from: 'left', to: 'right' }, 'left')).toEqual({ path: 'new' })
    expect(fileOn({ path: 'new', kind: 'mkdir', from: 'left', to: 'right' }, 'right')).toBeUndefined()
    expect(fileOn({ path: 'old', kind: 'rmdir', to: 'right' }, 'right')).toEqual({ path: 'old' })
    expect(fileOn({ path: 'old', kind: 'rmdir', to: 'right' }, 'left')).toBeUndefined()
  })
})
