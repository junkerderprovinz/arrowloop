// The numbers of the time picker's wheels, from GlimStone's `.glim-time-wheel`
// rules, and the arithmetic of a wheel that comes round again.

/** How many rows a wheel shows, the chosen one in the middle. */
export const WHEEL_ROWS = 5;
export const WHEEL_ROW = 48;
export const WHEEL_WIDTH = 88;
/** Where the fade from a wheel's top edge ends, as a share of its height. The lower one mirrors it. */
export const WHEEL_FADE = 0.38;

/** The minutes a wheel carries: every fifth. */
export const MINUTE_STEP = 5;

// More rows each way than a fling runs through before the wheel rests and goes
// back to its middle turn.
const FLING_ROWS = 60;

/** How often a wheel repeats its `count` values, an odd number so that one turn is the middle one. */
export function wheelTurns(count: number): number {
  return 2 * Math.ceil(FLING_ROWS / count) + 1;
}

/** The row of the middle turn that shows the same value as `row`. */
export function middleRow(row: number, count: number): number {
  return Math.floor(wheelTurns(count) / 2) * count + (row % count);
}

/** The row in the band while the wheel is scrolled to `offset`. */
export function rowAt(offset: number, height: number, count: number): number {
  return Math.min(wheelTurns(count) * count - 1, Math.max(0, Math.round(offset / height)));
}

/** A row's height, which grows with a large system font so that its digits are never cut. */
export function rowHeight(fontScale: number): number {
  return Math.max(WHEEL_ROW, 32 * fontScale);
}
