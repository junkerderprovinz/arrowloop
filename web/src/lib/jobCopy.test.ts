import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { jobCopy, stateFor, type CopyableJob } from './jobCopy.data'

describe('jobCopy', () => {
  it('names the first copy without a number', () => {
    const copy = jobCopy({ name: 'Fotos' }, [{ name: 'Fotos' }], 'Kopie', 'Neuer Auftrag')
    expect(copy.name).toBe('Fotos-Kopie')
  })

  it('counts up from 2, so a lone copy never carries a 1', () => {
    const jobs = [{ name: 'Fotos' }, { name: 'Fotos-Kopie' }, { name: 'Fotos-Kopie-2' }]
    expect(jobCopy({ name: 'Fotos' }, jobs, 'Kopie', 'x').name).toBe('Fotos-Kopie-3')
  })

  it('gives the copy its own state database', () => {
    const copy = jobCopy({ name: 'Fotos', state: 'state/Fotos.db' }, [], 'Kopie', 'x')
    expect(copy.state).toBe('state/Fotos-Kopie.db')
  })

  it('keeps off the record of a job that had the name of the copy before a rename', () => {
    const jobs = [{ name: 'Fotos' }, { name: 'Archiv', state: 'state/Fotos-Kopie.db' }]
    const copy = jobCopy({ name: 'Fotos' }, jobs, 'Kopie', 'x')
    expect(copy).toMatchObject({ name: 'Fotos-Kopie', state: 'state/Fotos-Kopie-2.db' })
  })

  // Running beside its original, the copy would undo the original's work.
  it('arrives held, whatever the original was', () => {
    const on: CopyableJob = { name: 'a', disabled: false }
    const unsaid: CopyableJob = { name: 'a' }
    expect(jobCopy(on, [], 'Kopie', 'x').disabled).toBe(true)
    expect(jobCopy(unsaid, [], 'Kopie', 'x').disabled).toBe(true)
  })

  // The id carries the original's history, which the copy has none of.
  it('leaves the id behind for the engine to give the copy its own', () => {
    const copy = jobCopy({ id: 'aaaaaaaaaaaa', name: 'Fotos' }, [{ name: 'Fotos' }], 'Kopie', 'x')
    expect(copy.id).toBeUndefined()
  })

  it('falls back to the translated name when the original has none', () => {
    const nameless: CopyableJob = {}
    expect(jobCopy(nameless, [], 'Kopie', 'Neuer Auftrag').name).toBe('Neuer Auftrag-Kopie')
  })

  it('carries everything else across untouched', () => {
    const source = { name: 'a', left: '/x', right: 'Ziel:y', schedule: '0 3 * * *' }
    const copy = jobCopy(source, [], 'Kopie', 'x')
    expect(copy.left).toBe('/x')
    expect(copy.right).toBe('Ziel:y')
    expect(copy.schedule).toBe('0 3 * * *')
  })

  // Read from the source, since no renderer here reaches the phone. A surface
  // that imports this module cannot grow its own copy of the rule.
  it.each([
    ['the container', 'src/pages/Editor.tsx', "from '../lib/jobCopy.data'"],
    ['the app', '../mobile/src/screens/Jobs.tsx', 'from "../../../web/src/lib/jobCopy.data"'],
  ])('%s duplicates through this module', (_who, file, importLine) => {
    const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
    expect(source).toContain('jobCopy')
    expect(source).toContain(importLine)
    // Nor a naming rule of its own.
    expect(source).not.toMatch(/\$\{base\}-\$\{n\}/)
  })
})

describe('the record a job starts with', () => {
  it('is named after the job', () => {
    expect(stateFor(' Photos ', [])).toBe('state/Photos.db')
  })

  it('is one no other job has', () => {
    expect(stateFor('Photos', [{ state: 'state/Photos.db' }, { state: 'state/Photos-2.db' }, {}])).toBe('state/Photos-3.db')
  })

  it('is no other one on a disk that reads upper and lower case alike', () => {
    expect(stateFor('photos', [{ state: 'state/Photos.db' }])).toBe('state/photos-2.db')
    expect(stateFor('PHOTOS', [{ state: 'state/photos.db' }, { state: 'state/Photos-2.DB' }])).toBe('state/PHOTOS-3.db')
  })

  it('takes nothing from the name that a file name cannot hold', () => {
    expect(stateFor('NAS/Photos: 2026?', [])).toBe('state/NAS-Photos- 2026-.db')
  })
})
