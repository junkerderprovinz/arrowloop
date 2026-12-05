import { describe, expect, it } from 'vitest'

import { nestedSide, sideClash } from './sideClash'

const phone = '/storage/emulated/0'

describe('one side inside the other', () => {
  it('is said at the inner side, with the folder to keep out', () => {
    expect(nestedSide({ left: phone, right: `${phone}/ALZiel` })).toEqual({ spot: 'right', folder: 'ALZiel' })
    expect(nestedSide({ left: `${phone}/DCIM/Camera/`, right: phone })).toEqual({ spot: 'left', folder: 'DCIM/Camera' })
    expect(nestedSide({ left: '/', right: '/mnt/user' })).toEqual({ spot: 'right', folder: 'mnt/user' })
  })

  it('is found on Windows whichever separator and case a path is written with', () => {
    expect(nestedSide({ left: 'D:\\Photos', right: 'd:/photos/2026/Sommer' })).toEqual({ spot: 'right', folder: '2026/Sommer' })
    expect(nestedSide({ left: 'C:\\', right: 'C:\\Backup' })).toEqual({ spot: 'right', folder: 'Backup' })
    expect(nestedSide({ left: 'C:\\Photos', right: 'D:\\Photos\\2026' })).toBeNull()
  })

  it('is found on one target, while a path from its root and one from home stay apart', () => {
    expect(nestedSide({ left: 'nas:', right: 'nas:photos' })).toEqual({ spot: 'right', folder: 'photos' })
    expect(nestedSide({ left: 'nas:photos', right: 'nas:photos/2026' })).toEqual({ spot: 'right', folder: '2026' })
    expect(nestedSide({ left: 'nas:photos', right: 'nas:/photos/2026' })).toBeNull()
    expect(nestedSide({ left: 'nas:photos', right: 'cloud:photos/2026' })).toBeNull()
  })

  it('leaves alone folders that only begin alike, and paths it cannot read', () => {
    expect(nestedSide({ left: `${phone}/Fotos`, right: `${phone}/Fotos-alt` })).toBeNull()
    expect(nestedSide({ left: `${phone}/DCIM`, right: 'nas:backup' })).toBeNull()
    expect(nestedSide({ left: '\\\\server\\share', right: '\\\\server\\share\\photos' })).toBeNull()
  })

  it('lets the job through when an exclusion names the inner folder', () => {
    for (const pattern of ['ALZiel', 'ALZiel/', '/ALZiel', '/ALZiel/', '/ALZiel/**']) {
      expect(nestedSide({ left: phone, right: `${phone}/ALZiel`, exclude: [pattern] }), pattern).toBeNull()
    }
    expect(nestedSide({ left: phone, right: `${phone}/Sicherung/ALZiel`, exclude: ['Sicherung/'] })).toBeNull()
  })

  it('still refuses when the exclusions name something else', () => {
    expect(nestedSide({ left: phone, right: `${phone}/ALZiel`, exclude: ['Android/', '/Music'] })).toEqual({
      spot: 'right',
      folder: 'ALZiel',
    })
  })

  it('leaves patterns and lists it cannot read to the engine', () => {
    const right = `${phone}/ALZiel`
    expect(nestedSide({ left: phone, right, exclude: ['AL*'] })).toBeNull()
    expect(nestedSide({ left: phone, right, include: ['DCIM/**'] })).toBeNull()
    expect(nestedSide({ left: phone, right, excludeSets: ['ziel'] })).toBeNull()
  })
})

describe('the clash a form says', () => {
  it('puts both sides in one place at the right side', () => {
    expect(sideClash({ left: 'D:\\Photos', right: 'D:\\Photos\\' })).toEqual({ spot: 'right', key: 'edit.sameSides' })
  })

  it('names the folder of a side inside the other', () => {
    expect(sideClash({ left: '/mnt/user/photos/2026', right: '/mnt/user/photos' })).toEqual({
      spot: 'left',
      key: 'edit.nestedSides',
      vars: { folder: '2026' },
    })
  })

  it('has nothing to say about a draft or two places apart', () => {
    expect(sideClash({ left: '', right: '' })).toBeNull()
    expect(sideClash({ left: '/mnt/user/photos', right: 'nas:photos' })).toBeNull()
  })
})
