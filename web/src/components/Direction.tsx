import { groupStage } from '../lib/controls'
import { KEY_CONTROL_H } from './Field'
import { IconBothWays, IconToLeft, IconToRight } from './glyphs'
import { useT, type TranslationKey } from '../lib/i18n'
import type { Direction } from '../lib/api'

/**
 * Which way a job may write, drawn as arrows because they take the same room
 * in every language. The word stays as the hover bubble and accessible name.
 */
export const DIRECTIONS: Direction[] = ['both', 'leftToRight', 'rightToLeft']

export const directionKey: Record<Direction, TranslationKey> = {
  both: 'direction.both',
  leftToRight: 'direction.toRight',
  rightToLeft: 'direction.toLeft',
}

export function DirectionGlyph({
  direction,
  size,
  flowing,
}: {
  direction: Direction
  size?: number
  /** While the job runs, the arrows travel the way the files go (`.al-flow` in index.css). */
  flowing?: boolean
}) {
  // Where the two sides are set larger, the arrow between them grows too.
  const box = {
    ...(size ? { width: size, height: size } : {}),
    ...(flowing ? { className: 'al-flow shrink-0', 'data-way': direction } : {}),
  }
  if (direction === 'leftToRight') return <IconToRight {...box} />
  if (direction === 'rightToLeft') return <IconToLeft {...box} />
  return <IconBothWays {...box} />
}

/** The direction of a job as it appears between the two sides in a list. */
export function DirectionMark({ direction, size }: { direction: Direction; size?: number }) {
  const { t } = useT()
  const name = t(directionKey[direction])
  return (
    <span
      className="inline-flex shrink-0 items-center text-stone-textMuted"
      data-tip={name}
      aria-label={name}
      role="img"
    >
      <DirectionGlyph direction={direction} size={size} />
    </span>
  )
}

/** The next direction in the cycle, wrapping back to both ways. */
export function nextDirection(current: Direction): Direction {
  const at = DIRECTIONS.indexOf(current)
  return DIRECTIONS[(at + 1) % DIRECTIONS.length]
}

/**
 * The editable direction, between the two sides it relates. It names the
 * current answer in words beside the arrow, since an arrow alone is easy to
 * pass over. Clicking or an arrow key cycles through the three answers.
 *
 * It stands on the neutral ground with the arrow in the accent, since the
 * window's one filled accent button is Save (GlimStone rule 3).
 */
export function DirectionSwitch({
  direction,
  onChange,
  vertical = false,
}: {
  direction: Direction
  onChange: (next: Direction) => void
  /** The sides stand above each other, left on top, so the arrow points down for left to right. */
  vertical?: boolean
}) {
  const { t } = useT()
  const name = t(directionKey[direction])
  // At least as wide as the longest of the three names, so the button does
  // not change size while it cycles.
  const stage = groupStage(DIRECTIONS.map((d) => t(directionKey[d])))

  return (
    <button
      type="button"
      onClick={() => onChange(nextDirection(direction))}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault()
          onChange(nextDirection(direction))
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault()
          // Two steps forward in a three-cycle is one step back.
          onChange(nextDirection(nextDirection(direction)))
        }
      }}
      aria-label={`${t('direction.label')}: ${name}`}
      className={`glim-btn glim-btn-key glim-btn-neutral glim-btn--neutral inline-flex ${KEY_CONTROL_H} shrink-0 items-center justify-center gap-2 px-4 text-body font-medium`}
      style={{ borderRadius: 'var(--radius-pill)', minWidth: `var(--btn-w-${stage})` }}
    >
      <span
        key={direction}
        className={`glim-btn-glyph al-way-glyph text-accentGlyph${vertical ? ' rotate-90' : ''}`}
        data-turned={vertical || undefined}
        aria-hidden
      >
        {/* No size prop: `.glim-btn-key` sizes the mark in CSS, which a width
            attribute on the svg would lose to anyway. */}
        <DirectionGlyph direction={direction} />
      </span>
      <span>{name}</span>
    </button>
  )
}
