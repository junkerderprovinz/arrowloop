import { describe, expect, it } from 'vitest'

import { pickedFile } from './download'

describe('a picked file', () => {
  it('stays text when it is text', () => {
    const bytes = new TextEncoder().encode('{"jobs":[]} ✓')
    expect(pickedFile('arrowloop.json', bytes)).toEqual({ name: 'arrowloop.json', text: '{"jobs":[]} ✓' })
  })

  it('travels as base64 when it holds a zero byte, as a zip or a database does', () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0xff])
    expect(pickedFile('foldersync.db.zip', bytes)).toEqual({ name: 'foldersync.db.zip', text: '', data: 'UEsDBAD/' })
  })
})
