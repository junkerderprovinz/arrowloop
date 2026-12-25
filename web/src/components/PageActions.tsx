import { watchButtonRowFit, type ConfirmVerb } from '@glimstone/core'
import { useLayoutEffect, useRef, type ReactNode, type Ref, type RefObject } from 'react'

import { Button } from '../lib/glimstone/Button'
import { useNarrow } from '../lib/narrow'
import { AskButton } from './AskButton'

/** What the corner reports to index.css, so toasts rise above it. */
const CLEARANCE = '--page-actions-clearance'

/** Reports how far the buttons in a bar at the bottom reach up, for as long as the bar is there. */
export function useClearance(bar: RefObject<HTMLElement | null>) {
  // It depends on what stands below the scroller, so it is measured.
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const root = document.documentElement
    const report = () => {
      const scroller = el.closest('main')
      const below = scroller ? window.innerHeight - scroller.getBoundingClientRect().bottom : 0
      const button = el.firstElementChild as HTMLElement | null
      root.style.setProperty(CLEARANCE, `${Math.max(0, below) + (button?.offsetHeight ?? 0) + 16}px`)
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(report)
    observer?.observe(el)
    window.addEventListener('resize', report)
    report()
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', report)
      root.style.removeProperty(CLEARANCE)
    }
  }, [bar])
}

/**
 * What a page is there for, in the same corner on every page: the bottom end
 * of the content column, floating over the rows that scroll under it.
 *
 * It is the last child of the page's root element and sticks to the bottom of
 * the scroller, so it is never fixed and needs no offset of its own. At the end
 * of the page it takes its place in the flow below the last row, 96px tall, so
 * it covers nothing. index.css lets the page's root fill the scroller, which
 * keeps the corner at the bottom of a page shorter than the window.
 */
export function PageActions({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null)
  useClearance(bar)

  return (
    <div
      ref={bar}
      data-testid="page-actions"
      className="glim-page-actions pointer-events-none sticky bottom-0 z-10 mt-auto flex min-h-24 items-end justify-end pb-4"
    >
      <div ref={watchButtonRowFit} className="glim-button-row pointer-events-auto gap-2.5">{children}</div>
    </div>
  )
}

/**
 * One button in that corner. The one a page exists for is `primary`, the only
 * filled accent in the view and the only one at the key size. On a
 * phone-narrow window every action shows its glyph alone.
 */
export function PageAction({
  label,
  labelKey,
  glyph,
  onClick,
  primary = false,
  disabled = false,
  busy = false,
  title,
  panel,
  ask,
  ref,
}: {
  label: string
  labelKey: string | null
  /** Required, because a phone shows nothing else. */
  glyph: ReactNode
  onClick: () => void
  primary?: boolean
  disabled?: boolean
  busy?: boolean
  /** What changes about the action: that it runs, or why it cannot. */
  title?: string
  /** Whether the panel the button opens stands open, for a button that opens one. */
  panel?: boolean
  /** For an action that cannot be undone: the button asks this first and runs on the second press. */
  ask?: ConfirmVerb
  ref?: Ref<HTMLButtonElement>
}) {
  const narrow = useNarrow()
  if (ask) {
    return (
      <AskButton
        label={label}
        labelKey={labelKey}
        glyph={glyph}
        tone={primary ? 'accent' : 'neutral'}
        variant="icon"
        verb={ask}
        onConfirm={onClick}
        disabled={disabled}
        busy={busy}
        title={title}
        size={primary ? 'key' : 'normal'}
        compact={narrow}
      />
    )
  }
  return (
    <Button
      ref={ref}
      label={label}
      labelKey={labelKey}
      glyph={glyph}
      tone={primary ? 'accent' : 'neutral'}
      variant="icon"
      onClick={onClick}
      disabled={disabled}
      busy={busy}
      title={title}
      size={primary ? 'key' : 'normal'}
      className={narrow ? 'glim-glyph-only' : undefined}
      {...(panel === undefined ? {} : { 'aria-haspopup': 'dialog' as const, 'aria-expanded': panel })}
    />
  )
}
