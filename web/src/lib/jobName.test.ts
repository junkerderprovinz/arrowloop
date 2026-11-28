import { describe, expect, it } from 'vitest'

import { folderName } from './jobName'

describe('the name a new job takes from its folder', () => {
  it('is the last folder of the path, on any kind of side', () => {
    expect(folderName('D:/Pictures')).toBe('Pictures')
    expect(folderName('C:\\Users\\me\\Documents\\')).toBe('Documents')
    expect(folderName('/mnt/user/photos')).toBe('photos')
    expect(folderName('nas:home/Pictures')).toBe('Pictures')
    expect(folderName('nas:Pictures')).toBe('Pictures')
  })

  it('is empty for a bare drive or the root of a target', () => {
    expect(folderName('D:/')).toBe('')
    expect(folderName('nas:')).toBe('')
    expect(folderName('')).toBe('')
  })
})
