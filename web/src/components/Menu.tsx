import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

import { IconAction } from './IconAction'
import { glyphFor } from '../lib/glyphFor'
import { BUBBLE_VIEWPORT_MARGIN } from '../lib/bubblePosition'
import { usePortalHue } from '../lib/glimstone/portalHue'
import { focusFirstMenuRow } from '../lib/menu'
import { useNarrow } from '../lib/narrow'
import { placeMenu } from '../lib/menuPlace'
import type { TranslationKey } from '../lib/i18n'

export type MenuItem = {
  label: string
  /** Picks the item's mark, the same way a button's key does. */
  labelKey: TranslationKey
  onSelect: () => void
  disabled?: boolean
  /** What the entry does, in the bubble its pointer brings up. */
  tip?: string
}

/** An item, or "-" for the line between two groups. */
export type MenuEntry = MenuItem | '-'

/**
 * A button that opens a short list of further actions, the rare and the
 * dangerous ones a page keeps out of its way. The list is portalled to the
 * body, since a card clips what overflows it, and an outside press, Escape, a
 * scroll or a resize closes it, as the listbox does.
 */
export function Menu({
  label,
  labelKey,
  items,
  hueIndex,
  glyph,
  size,
  corner,
  glyphOnly,
}: {
  label: string
  labelKey: TranslationKey
  items: MenuEntry[]
  hueIndex?: number
  glyph?: ReactNode
  /** The key height, for a menu in a page's header. */
  size?: 'default' | 'key'
  /** Among the page actions, where a phone shows the glyph alone, as theirs. */
  corner?: boolean
  /** The glyph without its word, where a row has no room for words. */
  glyphOnly?: boolean
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const narrow = useNarrow()

  // Button draws the control and has no props for these, so they are set on
  // the element it renders.
  useEffect(() => {
    trigger.current?.setAttribute('aria-haspopup', 'menu')
    trigger.current?.setAttribute('aria-expanded', String(open))
  }, [open])

  return (
    <>
      <IconAction ref={trigger} title={label} labelKey={labelKey} hueIndex={hueIndex} size={size} className={(corner && narrow) || glyphOnly ? 'glim-glyph-only' : ''} onClick={() => setOpen((was) => !was)}>
        {glyph}
      </IconAction>
      {open && <MenuPanel label={label} items={items} anchor={trigger} onClose={() => setOpen(false)} />}
    </>
  )
}

/**
 * The same list at the pointer, for a right-click on a row. It offers what the
 * row's own buttons and its More menu offer.
 */
export function ContextMenu({
  label,
  items,
  at,
  onClose,
}: {
  label: string
  items: MenuEntry[]
  at: { x: number; y: number }
  onClose: () => void
}) {
  return <MenuPanel label={label} items={items} point={at} onClose={onClose} />
}

function MenuPanel({
  label,
  items,
  anchor,
  point,
  onClose,
}: {
  label: string
  items: MenuEntry[]
  anchor?: RefObject<HTMLElement | null>
  point?: { x: number; y: number }
  onClose: () => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  const hue = usePortalHue(true, anchor ?? panel)
  const close = useRef(onClose)
  close.current = onClose

  useLayoutEffect(() => {
    const list = panel.current
    if (!list) return
    const size = { width: list.offsetWidth, height: list.offsetHeight }
    const viewport = { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }
    const rtl = document.documentElement.dir === 'rtl'
    if (point) {
      const margin = BUBBLE_VIEWPORT_MARGIN
      const left = rtl ? point.x - size.width : point.x
      setAt({
        left: Math.max(margin, Math.min(left, viewport.width - size.width - margin)),
        top: Math.max(margin, Math.min(point.y, viewport.height - size.height - margin)),
      })
      return
    }
    const box = anchor?.current?.getBoundingClientRect()
    if (box) setAt(placeMenu(box, size, viewport, rtl))
  }, [anchor, point])

  // Focus moves in once the list stands where it belongs; focusing it while
  // parked off screen would scroll the page, and a scroll closes it.
  useLayoutEffect(() => {
    if (at && panel.current) focusFirstMenuRow(panel.current)
  }, [at])

  useEffect(() => {
    const done = () => close.current()
    const press = (e: MouseEvent) => {
      const target = e.target as Node
      if (panel.current?.contains(target) || anchor?.current?.contains(target)) return
      done()
    }
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      done()
      anchor?.current?.focus()
    }
    document.addEventListener('mousedown', press)
    document.addEventListener('keydown', key, true)
    window.addEventListener('scroll', done, true)
    window.addEventListener('resize', done)
    return () => {
      document.removeEventListener('mousedown', press)
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('scroll', done, true)
      window.removeEventListener('resize', done)
    }
  }, [anchor])

  function move(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Tab') {
      onClose()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const all = Array.from(panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])
    const now = all.indexOf(document.activeElement as HTMLElement)
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? all.length - 1
          : (now + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length
    all[next]?.focus()
  }

  return createPortal(
    <div
      ref={panel}
      role="menu"
      aria-label={label}
      onKeyDown={move}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed z-50 flex min-w-48 flex-col rounded-card bg-stone-surface py-1 shadow-xl glim-fade${
        hue.className ? ` ${hue.className}` : ''
      }`}
      style={{ left: at?.left ?? -9999, top: at?.top ?? -9999, ...(hue.style ?? {}) } as CSSProperties}
    >
      {items.map((item, i) =>
        item === '-' ? (
          <div key={`-${i}`} role="separator" className="glim-menu-sep" />
        ) : (
          <button
            key={item.labelKey}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            data-tip={item.tip}
            onClick={() => {
              // The item goes with the list, so a window it opens would find no
              // control to hand the focus back to when it closes.
              anchor?.current?.focus({ preventScroll: true })
              onClose()
              item.onSelect()
            }}
            className="group flex w-full items-center gap-2.5 px-3 py-2 text-start text-body text-stone-textSub transition-colors hover:bg-hover hover:text-stone-text focus-visible:bg-hover focus-visible:text-stone-text disabled:cursor-not-allowed disabled:text-off"
          >
            <span className="flex w-4 shrink-0 justify-center text-stone-textMuted transition-colors group-enabled:group-hover:text-accentGlyphLit group-focus-visible:text-accentGlyphLit" aria-hidden>
              {glyphFor(item.labelKey)}
            </span>
            {item.label}
          </button>
        ),
      )}
    </div>,
    document.body,
  )
}
