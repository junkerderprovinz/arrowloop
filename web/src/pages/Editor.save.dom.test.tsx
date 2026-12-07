// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api, type RawJob } from '../lib/api'
import { handOver } from '../lib/sharedLists'
import { useJobConfig } from './Editor'

// What the engine's file holds. Another tab, a paired instance or a file
// manager changes it while the page is open.
let file: RawJob[] = []

beforeEach(() => {
  vi.spyOn(api, 'config').mockImplementation(async () => ({ jobs: file.map((j) => ({ ...j })) }))
  vi.spyOn(api, 'settings').mockResolvedValue({})
  vi.spyOn(api, 'volumes').mockResolvedValue({ volumes: [], registering: false, letters: false })
  vi.spyOn(api, 'remotes').mockResolvedValue({ remotes: [], backends: [], providers: [], unlisted: null })
  vi.spyOn(api, 'saveConfig').mockImplementation(async (jobs) => {
    file = jobs
    return { jobs }
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

async function opened() {
  const hook = renderHook(() => useJobConfig(() => {}))
  await waitFor(() => expect(hook.result.current.jobs).not.toBeNull())
  return hook.result
}

describe('saving the job list', () => {
  it('keeps a job added elsewhere since the page read the file', async () => {
    file = [{ id: 'a', name: 'photos', left: '/a', right: '/b' }]
    const editor = await opened()
    file = [...file, { id: 'b', name: 'music', left: '/m', right: '/n' }]

    act(() => editor.current.patch(0, { schedule: '0 3 * * *' }))
    await act(async () => {
      await editor.current.save()
    })

    expect(file).toEqual([
      { id: 'a', name: 'photos', left: '/a', right: '/b', schedule: '0 3 * * *' },
      { id: 'b', name: 'music', left: '/m', right: '/n' },
    ])
    expect(editor.current.jobs?.map((j) => j.name)).toEqual(['photos', 'music'])
  })

  it('keeps what changed elsewhere in a job nobody touched here', async () => {
    file = [
      { id: 'a', name: 'photos', left: '/a', right: '/b', excludeSets: ['media'] },
      { id: 'b', name: 'music', left: '/m', right: '/n', excludeSets: ['media'] },
    ]
    const editor = await opened()
    file = handOver(file, 'media', ['*.mp3'])

    act(() => editor.current.patch(0, { excludeSets: undefined, exclude: ['*.mp3'] }))
    await act(async () => {
      await editor.current.save()
    })

    const music = file.find((j) => j.name === 'music')!
    expect(music.excludeSets).toBeUndefined()
    expect(music.exclude).toEqual(['*.mp3'])
  })

  it('leaves out a job removed elsewhere that nobody touched here', async () => {
    file = [
      { id: 'a', name: 'photos', left: '/a', right: '/b' },
      { id: 'b', name: 'music', left: '/m', right: '/n' },
    ]
    const editor = await opened()
    file = file.filter((j) => j.id !== 'b')

    act(() => editor.current.patch(0, { schedule: '0 3 * * *' }))
    await act(async () => {
      await editor.current.save()
    })

    expect(file.map((j) => j.name)).toEqual(['photos'])
  })

  it('writes a field changed here over the same field changed elsewhere', async () => {
    file = [{ id: 'a', name: 'photos', left: '/a', right: '/b', schedule: '@daily' }]
    const editor = await opened()
    file = [{ ...file[0], schedule: '@hourly', watch: true }]

    act(() => editor.current.patch(0, { schedule: '0 3 * * *' }))
    await act(async () => {
      await editor.current.save()
    })

    expect(file).toEqual([{ id: 'a', name: 'photos', left: '/a', right: '/b', schedule: '0 3 * * *', watch: true }])
  })

  it('renames a job from a file written before ids', async () => {
    file = [
      { name: 'photos', left: '/a', right: '/b' },
      { name: 'music', left: '/m', right: '/n' },
    ]
    const editor = await opened()

    act(() => editor.current.patch(0, { name: 'pictures' }))
    await act(async () => {
      await editor.current.save()
    })

    expect(file.map((j) => j.name)).toEqual(['pictures', 'music'])
  })
})
