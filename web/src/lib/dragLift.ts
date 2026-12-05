// Reordering a column by dragging, as GlimStone's "Reordering by dragging"
// describes it and BombVault's lib/dragLift.ts does it: the carried item lifts
// and follows the pointer, the others tremble and slide aside while it passes,
// and on release it slides into its gap. Escape or a cancelled pointer
// slides everything back and writes nothing. tokens.css draws the three states
// from the --drag-* tokens; the code here sets only each item's `translate`
// and switches the classes.
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'

import { dropIndex, type DropRect } from './glimstone/dropIndex'
import { useDragArmed } from './glimstone/useDragArmed'
import { withArrivals } from './jobOrder'

const LIFT = 'glim-drag-lift'
const SHIFT = 'glim-drag-shift'
const SETTLE = 'glim-drag-settle'

/** How far a mouse press travels before it becomes a drag: Windows' SM_CXDRAG. */
const THRESHOLD_PX = 5

/**
 * A finger arms a drag by holding this long, and moving further than
 * HOLD_SLOP_PX first makes it a scroll or a tap instead.
 */
const HOLD_MS = 300
const HOLD_SLOP_PX = 8

/** How long the held item rests in one that holds others before that one is told, as a folded group opens. */
const REST_MS = 500

function liftScale(node: HTMLElement): number {
  return parseFloat(getComputedStyle(node).getPropertyValue('--drag-lift-scale')) || 1
}

function settleMs(node: HTMLElement): number {
  return Math.max(0, ...getComputedStyle(node).transitionDuration.split(',').map(parseFloat)) * 1000
}

/** The vertical translate a node is painted with, a slide in flight included. */
function shiftOf(node: HTMLElement): number {
  const t = getComputedStyle(node).translate
  return t === 'none' ? 0 : parseFloat(t.split(' ')[1] ?? '0') || 0
}

/**
 * Where a node's top sits in the column, which an item inside a card is
 * measured against too. Offsets ignore `translate`, so a slide in flight does
 * not count.
 */
function topIn(node: HTMLElement, column: HTMLElement | null): number {
  let top = 0
  for (let at: HTMLElement | null = node; at && at !== column; at = at.offsetParent as HTMLElement | null) top += at.offsetTop
  return top
}

function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, at) => id === b[at])
}

/** The item a press lifted, measured when it armed. */
interface Lifted {
  id: string
  downY: number
  top: number
  scale: number
}

interface Press {
  id: string
  x: number
  y: number
  pointerId: number
  /** A finger arms by holding still; a mouse or pen by moving past the threshold. */
  hold: boolean
}

export interface Reorder {
  /** The order to draw: the live one while an item is carried or landing. */
  order: string[]
  /** The item in the hand, or null. */
  held: string | null
  press: (e: ReactPointerEvent<HTMLElement>, id: string) => void
  /** The drag class for an item: lifted, landing, making room or none. */
  look: (id: string) => string
  /**
   * For the item's click handler: whether this click is the release of a drag
   * and has to be swallowed, since the items are links. Only a pointer's click
   * counts; a key or a screen reader activates with a detail of 0.
   */
  endsDrag: (e: { detail: number }) => boolean
}

export interface ReorderOptions {
  /** A mouse arms by holding still as a finger does, so a short click on an item stays a click. */
  holdMouse?: boolean
  /**
   * Whether an item holds the ones after it in the order, up to the next such
   * item, as a group's card holds its jobs. Its element contains theirs, and
   * an item carried into it joins it at the place it is let go. Such items
   * move only past each other, the others with them.
   */
  holds?: (id: string) => boolean
  /** Told once a carried item has rested in one that holds others, so a folded group can open. */
  onRest?: (holder: string) => void
  /**
   * Set while the order cannot change, as in a sorted list. A press that would
   * lift calls it instead, so the list can say why, and its click is swallowed.
   */
  locked?: () => void
}

/**
 * The drag gesture for a column of ids. `container` is a positioned element
 * around the items, and `attr` the attribute carrying each item's id.
 * `onReorder` gets the full new order after a drop that changed it.
 */
export function useReorder(
  ids: readonly string[],
  container: RefObject<HTMLElement | null>,
  attr: string,
  onReorder: (ids: string[]) => void,
  options: ReorderOptions = {},
): Reorder {
  // liveOrder is the order laid out while an item is held or landing, and
  // null otherwise. Positions go straight to each item's `translate` rather
  // than through state, so the held item keeps up with the pointer.
  const [held, setHeld] = useState<string | null>(null)
  const [settling, setSettling] = useState<string | null>(null)
  const [liveOrder, setLiveOrder] = useState<string[] | null>(null)
  const zone = useRef<string | null>(null)
  const restTimer = useRef<number | null>(null)
  const holdTimer = useRef<number | null>(null)
  const pressed = useRef<Press | null>(null)
  const pointerY = useRef(0)
  const lifted = useRef<Lifted | null>(null)
  // Where each item was painted before liveOrder moved it, for the slide.
  const slideFrom = useRef<Map<string, number> | null>(null)
  const swallow = useRef(false)

  // Mirrors for the document listeners, which bind once.
  const liveRef = useRef<string[] | null>(null)
  const idsRef = useRef(ids)
  idsRef.current = ids
  const onReorderRef = useRef(onReorder)
  onReorderRef.current = onReorder
  const optionsRef = useRef(options)
  optionsRef.current = options

  useDragArmed(container, held !== null)

  const nodes = (): HTMLElement[] => Array.from(container.current?.querySelectorAll<HTMLElement>(`[${attr}]`) ?? [])
  const nodeOf = (id: string) => nodes().find((node) => node.getAttribute(attr) === id)
  const top = (node: HTMLElement) => topIn(node, container.current)
  const box = (node: HTMLElement): DropRect => ({ left: 0, top: top(node), width: node.offsetWidth, height: node.offsetHeight })
  const holds = (id: string) => !!optionsRef.current.holds?.(id)
  /** The item a node stands inside, as a job stands in its group's card. */
  const outerOf = (node: HTMLElement) => node.parentElement?.closest<HTMLElement>(`[${attr}]`) ?? null
  /** How far the items around a node are painted from their place, which moves the node with them. */
  function carriedBy(node: HTMLElement): number {
    let by = 0
    for (let at = outerOf(node); at; at = outerOf(at)) by += shiftOf(at)
    return by
  }

  function cancelPress() {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
    pressed.current = null
  }

  function press(e: ReactPointerEvent<HTMLElement>, id: string) {
    // A second finger during a drag does not start another.
    if (e.button !== 0 || lifted.current) return
    cancelPress()
    const hold = e.pointerType === 'touch' || !!optionsRef.current.holdMouse
    pressed.current = { id, x: e.clientX, y: e.clientY, pointerId: e.pointerId, hold }
    pointerY.current = e.clientY
    swallow.current = false
    if (hold) {
      const downY = e.clientY
      holdTimer.current = window.setTimeout(() => {
        holdTimer.current = null
        lift(id, downY)
      }, HOLD_MS)
    }
  }

  function lift(id: string, downY: number) {
    const locked = optionsRef.current.locked
    if (locked) {
      cancelPress()
      swallow.current = true
      locked()
      return
    }
    const node = nodeOf(id)
    if (!node) return
    lifted.current = { id, downY, top: top(node), scale: liftScale(node) }
    // A held mouse button would go on selecting the text it was pressed on.
    window.getSelection()?.removeAllRanges()
    setSettling(null)
    setHeld(id)
    setLiveOrder([...idsRef.current])
  }

  /**
   * Where the held item's top goes for the current pointer. Only the drawn
   * item is kept inside the column: aimed from there, the lift's inset would
   * leave the first and last slots out of reach.
   */
  function heldAt(h: Lifted, node: HTMLElement, drawn: boolean): number {
    const y = h.top + pointerY.current - h.downY
    if (!drawn) return y
    // Measured each time, since the column and the held item itself, a card
    // that leaves its rows behind, can change size mid-drag. The scale's growth
    // insets the range, so a column that scrolls grows no scrollbar.
    const height = node.offsetHeight
    const grow = ((h.scale - 1) / 2) * height
    const all = nodes()
    const min = Math.min(...all.map(top)) + grow
    const max = Math.max(...all.map((n) => top(n) + n.offsetHeight)) - height - grow
    return Math.min(Math.max(y, min), max)
  }

  /** Starts the rest timer whenever the carried item enters another holder. */
  function enter(holder: string | null) {
    if (holder === zone.current) return
    zone.current = holder
    if (restTimer.current !== null) window.clearTimeout(restTimer.current)
    restTimer.current = holder === null ? null : window.setTimeout(() => optionsRef.current.onRest?.(holder), REST_MS)
  }

  function placeHeld(h: Lifted) {
    const node = nodeOf(h.id)
    if (!node) return
    // Before any layout is read, so the scale changes in the same style pass
    // as the lift class that transitions it.
    node.style.scale = String(h.scale)
    node.style.translate = `0px ${heldAt(h, node, true) - top(node) - carriedBy(node)}px`
  }

  /**
   * The order the held item's position asks for, from measured boxes, so an
   * item taller than its neighbours is aimed at correctly. An item that holds
   * others moves among its kind. Any other goes into the holder whose top its
   * middle has passed, or before the first holder, at the place it reaches
   * among the items there.
   */
  function aim(h: Lifted, node: HTMLElement): string[] {
    const order = liveRef.current ?? [...idsRef.current]
    const slot = box(node)
    const at = { ...slot, top: heldAt(h, node, false) }
    const boxes = (run: readonly string[]) =>
      run.flatMap((id) => {
        const n = nodeOf(id)
        return n ? [box(n)] : []
      })
    // The order cut where each holder starts: the items before the first, then each holder with its own.
    const runs: string[][] = [[]]
    for (const id of order) {
      if (holds(id)) runs.push([id])
      else if (id !== h.id) runs[runs.length - 1]!.push(id)
    }
    const [loose, ...holders] = runs as [string[], ...string[][]]
    if (holds(h.id)) {
      const [held] = holders.splice(holders.findIndex((run) => run[0] === h.id), 1)
      holders.splice(dropIndex(at, slot, boxes(holders.map((run) => run[0]!))), 0, held!)
      return [loose, ...holders].flat()
    }
    const middle = at.top + slot.height / 2
    let into = -1
    holders.forEach((run, i) => {
      const n = nodeOf(run[0]!)
      if (n && top(n) <= middle) into = i
    })
    const run = into < 0 ? loose : holders[into]!
    const first = into < 0 ? 0 : 1
    run.splice(first + dropIndex(at, slot, boxes(run.slice(first))), 0, h.id)
    enter(into < 0 ? null : run[0]!)
    return [loose, ...holders].flat()
  }

  /** Where each item is painted, the slides of the items it stands in included. */
  function painted(): Map<string, number> {
    const out = new Map<string, number>()
    for (const node of nodes()) {
      const id = node.getAttribute(attr)
      if (id) out.set(id, top(node) + shiftOf(node) + carriedBy(node))
    }
    return out
  }

  function release(h: Lifted) {
    lifted.current = null
    enter(null)
    swallow.current = true
    const node = nodeOf(h.id)
    if (node) node.style.scale = ''
    setHeld(null)
    setSettling(h.id)
  }

  // After every render, since a new liveOrder moves the items in the DOM: the
  // held item is placed under the pointer again, and every item the order
  // moved starts from where it was painted and slides to its new slot.
  useLayoutEffect(() => {
    const h = lifted.current
    if (h) placeHeld(h)
    const from = slideFrom.current
    if (!from) return
    slideFrom.current = null
    // An item inside another moves with it, so it slides only by what the
    // two differ. A card comes before its rows in the document.
    const moved: HTMLElement[] = []
    const shifted = new Map<HTMLElement, number>()
    for (const node of nodes()) {
      const id = node.getAttribute(attr)
      const outer = outerOf(node)
      const around = outer ? (shifted.get(outer) ?? 0) : 0
      const was = id ? from.get(id) : undefined
      const total = was === undefined || id === h?.id ? around : was - top(node)
      shifted.set(node, total)
      const dy = total - around
      if (dy === 0 || id === h?.id) continue
      node.style.transition = 'none'
      node.style.translate = `0px ${dy}px`
      moved.push(node)
    }
    if (moved.length === 0) return
    // Reading layout commits the jump back, so the transition starts from there.
    void container.current?.offsetWidth
    for (const node of moved) {
      node.style.transition = ''
      node.style.translate = '0px 0px'
    }
  })

  // The dropped item slides into its slot, and once it has landed the offsets
  // and liveOrder go, leaving the order to `ids`.
  useLayoutEffect(() => {
    if (!settling) return
    const node = nodeOf(settling)
    let ms = 0
    if (node) {
      node.style.translate = '0px 0px'
      ms = settleMs(node)
    }
    const timer = window.setTimeout(() => {
      for (const n of nodes()) n.style.translate = ''
      setSettling(null)
      setLiveOrder(null)
    }, ms)
    return () => window.clearTimeout(timer)
    // nodeOf and nodes read the container's DOM, not render state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settling])

  // The list's element can change under the hook, as when the settings strip
  // gives way to the column, and its guards have to move with it.
  const [el, setEl] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (container.current !== el) setEl(container.current)
  })

  // Once armed the gesture is the drag's: a long press opens no context menu,
  // a moving finger does not scroll and a held mouse selects no text. Bound
  // natively, since React's touchmove listener is passive and cannot cancel.
  useEffect(() => {
    if (!el) return
    function onMenu(e: Event) {
      if (lifted.current || pressed.current?.hold) e.preventDefault()
    }
    function whileLifted(e: Event) {
      if (lifted.current) e.preventDefault()
    }
    el.addEventListener('contextmenu', onMenu)
    el.addEventListener('touchmove', whileLifted, { passive: false })
    el.addEventListener('selectstart', whileLifted)
    return () => {
      el.removeEventListener('contextmenu', onMenu)
      el.removeEventListener('touchmove', whileLifted)
      el.removeEventListener('selectstart', whileLifted)
    }
  }, [el])

  // On the document, so a pointer that leaves the pressed item is still tracked.
  useEffect(() => {
    function onMove(e: PointerEvent) {
      const p = pressed.current
      if (!p || e.pointerId !== p.pointerId) return
      pointerY.current = e.clientY
      const h = lifted.current
      if (!h) {
        const dx = Math.abs(e.clientX - p.x)
        const dy = Math.abs(e.clientY - p.y)
        // Moving before a hold arms makes it a tap or a scroll.
        if (p.hold) {
          if (dx > HOLD_SLOP_PX || dy > HOLD_SLOP_PX) cancelPress()
        } else if (dx >= THRESHOLD_PX || dy >= THRESHOLD_PX) {
          lift(p.id, p.y)
        }
        return
      }
      placeHeld(h)
      const node = nodeOf(h.id)
      if (!node) return
      const next = aim(h, node)
      const shown = liveRef.current
      if (shown && !sameOrder(next, shown)) {
        slideFrom.current = painted()
        setLiveOrder(next)
      }
    }

    function onUp(e: PointerEvent) {
      if (e.pointerId !== pressed.current?.pointerId) return
      cancelPress()
      const h = lifted.current
      if (!h) return
      // A drop where it started is not a change and writes nothing.
      const order = liveRef.current ?? [...idsRef.current]
      if (!sameOrder(order, idsRef.current)) onReorderRef.current(order)
      release(h)
    }

    function putBack(h: Lifted) {
      cancelPress()
      enter(null)
      const order = liveRef.current
      if (order && !sameOrder(order, idsRef.current)) {
        // The others go home while the item is still lifted, so it lands from
        // under the pointer rather than jumping to its old slot first.
        slideFrom.current = painted()
        flushSync(() => setLiveOrder([...idsRef.current]))
      }
      release(h)
    }

    function onCancel(e: PointerEvent) {
      if (e.pointerId !== pressed.current?.pointerId) return
      const h = lifted.current
      if (h) putBack(h)
      else cancelPress()
    }

    function onEscape(e: KeyboardEvent) {
      const h = lifted.current
      if (e.key === 'Escape' && h) putBack(h)
    }

    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onCancel)
    document.addEventListener('keydown', onEscape)
    return () => {
      cancelPress()
      if (restTimer.current !== null) window.clearTimeout(restTimer.current)
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onCancel)
      document.removeEventListener('keydown', onEscape)
    }
    // The listeners read refs, so only these values need a re-bind.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attr])

  // Items that arrive mid-drag are drawn where they belong rather than left
  // out until it ends, and a drop writes them too.
  const order = liveOrder ? withArrivals(liveOrder, ids) : [...ids]
  liveRef.current = liveOrder ? order : null

  function look(id: string): string {
    if (id === held) return LIFT
    if (id === settling) return SETTLE
    return held !== null || settling !== null ? SHIFT : ''
  }

  function endsDrag(e: { detail: number }): boolean {
    const ends = swallow.current && e.detail > 0
    swallow.current = false
    return ends
  }

  return { order, held, press, look, endsDrag }
}
