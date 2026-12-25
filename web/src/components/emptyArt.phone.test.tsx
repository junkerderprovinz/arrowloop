// @vitest-environment jsdom
// The phone draws its empty pictures from the markup the web renders, so the two
// cannot drift apart. The phone has no stylesheet and moves each part on its own,
// so every part goes over as a picture of its own with its classes kept for the
// phone to colour, and with the point its pop and its idling turn about.
// `npx vitest run -u src/components/emptyArt.phone.test.tsx` draws the phone's
// copy afresh after a picture here changed.
import { EMPTY_ART, type EmptyArtName } from '@glimstone/core'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { EmptyPicture, type EmptyKind } from './emptyArt'

afterEach(cleanup)

/** The kinds the phone's empty cards show. */
const PHONE: EmptyKind[] = ['anomalies', 'cloud', 'conflicts', 'history', 'instances', 'jobs', 'lists', 'log', 'preview', 'shares', 'trash', 'vpn']

type Box = [left: number, top: number, right: number, bottom: number]

const grow = (a: Box | null, b: Box | null): Box | null =>
  !a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]

// Only translate and scale occur in the pictures, so a box stays a box.
function place(box: Box | null, transform: string | null): Box | null {
  if (!box || !transform) return box
  const steps = [...transform.matchAll(/(translate|scale)\(([^)]*)\)/g)].reverse()
  let [l, t, r, b] = box
  for (const [, kind, args] of steps) {
    const [x = 0, y = kind === 'scale' ? x : 0] = args!.split(/[\s,]+/).map(Number)
    if (kind === 'translate') [l, t, r, b] = [l + x, t + y, r + x, b + y]
    else [l, t, r, b] = [l * x, t * y, r * x, b * y]
  }
  return [l, t, r, b]
}

// The extent of an outline from its points, its curves' control points
// included, which is close enough for a centre to turn about.
function pathBox(d: string): Box | null {
  let box: Box | null = null
  let x = 0
  let y = 0
  for (const [, cmd, args] of d.matchAll(/([MLHVQAZ])([^MLHVQAZ]*)/g)) {
    const n = args!.trim() ? args!.trim().split(/[\s,]+/).map(Number) : []
    const points: [number, number][] = []
    if (cmd === 'H') points.push([(x = n[0]!), y])
    else if (cmd === 'V') points.push([x, (y = n[0]!)])
    else if (cmd === 'A') points.push([(x = n[5]!), (y = n[6]!)])
    else for (let k = 0; k + 1 < n.length; k += 2) points.push([(x = n[k]!), (y = n[k + 1]!)])
    for (const [px, py] of points) box = grow(box, [px, py, px, py])
  }
  return box
}

function boxOf(el: Element): Box | null {
  if (el.closest('clipPath')) return null
  let own: Box | null = null
  const n = (name: string) => Number(el.getAttribute(name))
  if (el.tagName === 'circle') own = [n('cx') - n('r'), n('cy') - n('r'), n('cx') + n('r'), n('cy') + n('r')]
  else if (el.tagName === 'rect') own = [n('x'), n('y'), n('x') + n('width'), n('y') + n('height')]
  else if (el.tagName === 'path') own = pathBox(el.getAttribute('d') ?? '')
  for (const child of el.children) own = grow(own, boxOf(child))
  return place(own, el.getAttribute('transform'))
}

const round = (v: number) => Math.round(v * 10) / 10

/** A part as the phone draws it: its markup, clip paths first, and where it turns about. */
function part(el: Element) {
  const box = boxOf(el)!
  const clips = [...el.querySelectorAll('clipPath')]
  clips.forEach((c) => c.remove())
  return {
    markup: clips.map((c) => c.outerHTML).join('') + el.innerHTML,
    at: [round((box[0] + box[2]) / 2), round((box[1] + box[3]) / 2)],
  }
}

function drawn(kind: EmptyKind) {
  const { container } = render(<EmptyPicture kind={kind} />)
  const parts = [...container.querySelectorAll('svg > [data-part]')]
  const named = (name: string) => parts.find((p) => p.getAttribute('data-part') === name)
  const pop = (name: string) => {
    const el = named(name)?.querySelector('.glim-art-pop')
    return el ? part(el) : undefined
  }
  const flat = (name: string) => {
    const el = named(name)
    return el ? part(el).markup : undefined
  }
  return {
    body: flat('body')!,
    detail: flat('detail'),
    add: pop('add'),
    mark: pop('mark'),
    motes: parts.filter((p) => p.getAttribute('data-part') === 'mote').map((p) => part(p.querySelector('.glim-art-orbit')!)),
  }
}

const SHEET = [200, 150] as const

/**
 * One of GlimStone's own pictures, by the names of its parts. Its clip paths
 * stand apart from the parts that use them, and a picture on a sheet of another
 * size is scaled onto the phone's.
 */
function shipped(name: EmptyArtName, names: { body: string; detail?: string[]; add?: string; mark?: string }) {
  const svg = new DOMParser().parseFromString(EMPTY_ART[name], 'text/html').querySelector('svg')!
  const [x, y, width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number]
  const k = Math.min(SHEET[0] / width, SHEET[1] / height)
  const fit = [round((SHEET[0] - width * k) / 2 - x * k), round((SHEET[1] - height * k) / 2 - y * k)] as const
  const own = k === 1 && !fit[0] && !fit[1]
  const of = (el: Element) => {
    const turned = el.getAttribute('transform')
    if (turned) el.innerHTML = `<g transform="${turned}">${el.innerHTML}</g>`
    for (const [, id] of el.innerHTML.matchAll(/url\(#([^)]+)\)/g)) el.prepend(svg.querySelector(`#${id}`)!)
    const { markup, at } = part(el)
    if (own) return { markup, at }
    return {
      markup: `<g transform="translate(${fit.join(' ')}) scale(${Math.round(k * 1e4) / 1e4})">${markup}</g>`,
      at: [round(at[0]! * k + fit[0]), round(at[1]! * k + fit[1])],
    }
  }
  const named = (part: string) => svg.querySelector(`[data-part="${part}"]`)!
  const pop = (part?: string) => (part ? of(named(part).querySelector('.glim-art-pop')!) : undefined)
  return {
    body: of(named(names.body)).markup,
    detail: names.detail?.map((n) => of(named(n)).markup).join(''),
    add: pop(names.add),
    mark: pop(names.mark),
    motes: [...svg.querySelectorAll('.glim-art-orbit')].map(of),
  }
}

it('hands the phone the empty pictures it shows, part by part', async () => {
  const drawings = {
    ...Object.fromEntries(PHONE.map((kind) => [kind, drawn(kind)])),
    password: shipped('signin-password', { body: 'field', add: 'plus' }),
    fortress: shipped('empty-fortress', { body: 'tower', mark: 'flag' }),
    permissions: shipped('empty-permissions', { body: 'sheet' }),
    // The lid lies behind the box, so it is the body the box stands over.
    nothing: shipped('empty', { body: 'lid', detail: ['box-back', 'box-inside', 'box-front'] }),
  }
  const file =
    '// Drawn by web/src/components/emptyArt.phone.test.tsx from the web\'s empty\n' +
    '// pictures; run it with -u there after a picture changed.\n' +
    'import type { Drawing } from "./drawing.ts";\n\n' +
    `export const DRAWINGS: Record<${Object.keys(drawings).map((k) => JSON.stringify(k)).join(' | ')}, Drawing> = ${JSON.stringify(drawings, null, 2)};\n`
  await expect(file).toMatchFileSnapshot('../../../mobile/src/pictures/drawings.ts')
})
