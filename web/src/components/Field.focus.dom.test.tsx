// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Choice, Day, Lines, NumberField, Secret, Text } from './Field'

afterEach(cleanup)

// The fields take GlimStone's shell, whose stylesheet draws their rest, hover,
// focus and ring, so nothing of the app's own may sit on top of it.
function wearsTheShell(el: Element, shell: string) {
  const classes = [...el.classList]
  expect(classes, el.outerHTML).toContain(shell)
  expect(classes.filter((c) => /^(bg-|focus|outline)/.test(c)), el.outerHTML).toEqual([])
}

describe('a field', () => {
  it("wears GlimStone's field shell, whatever it holds", () => {
    render(
      <>
        <Text value="Nextcloud" onChange={() => {}} label="Name" />
        <Day value="2026-11-18" onChange={() => {}} label="Day" />
        <NumberField value={3} onChange={() => {}} label="Count" />
        <Lines value={['a']} onChange={() => {}} />
        <Secret value="" onChange={() => {}} label="Password" />
      </>,
    )
    for (const box of [screen.getByLabelText('Name'), screen.getByLabelText('Day'), document.querySelector('textarea')!, screen.getByLabelText('Password')]) {
      wearsTheShell(box, 'glim-input')
    }
    wearsTheShell(screen.getByLabelText('Count'), 'glim-num-field')
  })

  it("is GlimStone's select where it picks one of a list", () => {
    render(<Choice label="Mode" value="a" onChange={() => {}} options={[{ value: 'a', label: 'A' }]} />)
    wearsTheShell(screen.getByRole('combobox', { name: 'Mode' }), 'glim-select-trigger')
  })

  it('is drawn the same way everywhere else in the app', () => {
    const src = join(dirname(fileURLToPath(import.meta.url)), '..')
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name)
        return statSync(path).isDirectory() ? files(path) : /\.tsx$/.test(name) && !name.includes('.test.') ? [path] : []
      })
    const washed = files(src).filter((file) => /focus(-visible)?:brightness-/.test(readFileSync(file, 'utf8')))
    expect(washed.map((file) => file.slice(src.length + 1))).toEqual([])
  })
})
