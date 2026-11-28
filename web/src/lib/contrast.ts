// The contrast arithmetic of WCAG 2, and the inks the colour engine computes
// with it. Every ink it hands out reaches 4.5:1, the minimum for body text,
// whatever colour somebody picked or the system supplied.

import { darkenTo, INK_LIGHTNESS, lightenTo, stoneOf } from './oklab.ts';

/** The ratio body text needs, and the floor of every ink computed here. */
export const MIN_TEXT_CONTRAST = 4.5;

// Carbon's own ink: on a yellow accent a brown-tinted black reads as a smudge.
const DARK_INK = '#161616';
const WHITE = '#FFFFFF';
const BLACK = '#000000';

/**
 * The stone steps of tokens.css the inks are measured on, as the lightness,
 * the share of the accent's chroma and its cap: each ramp's card, where accent
 * text mostly sits, and each ramp's text, which a filled control's hover moves
 * toward. OLED's darker card only adds to the dark figure, so the dark ink
 * holds there as well. On light the step itself is set on surface2 and clears
 * it for any colour, so the card and the wash are the grounds left to check.
 */
export const STONE = {
  lightCard: [0.997, 0.01, 0.002],
  darkCard: [0.235, 0.07, 0.011],
  lightText: [0.2, 0.05, 0.009],
  darkText: [0.95, 0.03, 0.005],
  lightSurface2: [0.955, 0.03, 0.005],
  darkSurface3: [0.36, 0.07, 0.011],
} as const;
// The share of the accent in --accent-soft, which applyAccent writes.
const SOFT_SHARE = 0.14;


type Rgb = [number, number, number];

export function validHex(hex: string | undefined): hex is string {
  return !!hex && /^#[0-9a-fA-F]{6}$/.test(hex);
}

function rgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hexOf(c: Rgb): string {
  return '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** `amount` of `to` in `from`, the way color-mix() in srgb mixes. */
function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return [0, 1, 2].map((i) => from[i]! + (to[i]! - from[i]!) * amount) as Rgb;
}

/**
 * Relative luminance. The channels are linearised first because raw sRGB
 * overstates blue and understates green.
 */
function luminance(c: Rgb): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}

function ratio(a: Rgb, b: Rgb): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** The WCAG contrast ratio of two `#rrggbb` colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  return ratio(rgb(a), rgb(b));
}

/**
 * `from` moved toward `to` just far enough to reach the minimum against
 * `ground`, as a hex colour. The ratio only grows on the way, as long as `to`
 * lies on the far side of `from` from the ground, so halving finds the least
 * amount that does it.
 */
function pushed(from: Rgb, to: Rgb, ground: Rgb): string {
  const reaches = (t: number) => ratio(mix(from, to, t).map(Math.round) as Rgb, ground) >= MIN_TEXT_CONTRAST;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (reaches(mid)) hi = mid;
    else lo = mid;
  }
  return hexOf(mix(from, to, hi));
}

/**
 * The ink for text or a glyph on a fill of the given colour: white or Carbon's
 * near-black, whichever reads better. On the mid-tones where neither reaches
 * 4.5:1, the near-black goes on toward black until it does, which it always
 * can.
 */
export function contrastOn(hex: string): string {
  if (!validHex(hex)) return WHITE;
  const fill = rgb(hex);
  const onWhite = ratio(fill, rgb(WHITE));
  const onDark = ratio(fill, rgb(DARK_INK));
  if (onWhite > onDark && onWhite >= MIN_TEXT_CONTRAST) return WHITE;
  if (onDark >= MIN_TEXT_CONTRAST) return DARK_INK;
  return pushed(rgb(DARK_INK), rgb(BLACK), fill);
}

/**
 * The accent used as ink on each ramp, where the theme's own derivation in
 * tokens.css falls short of 4.5:1 on its card or on the accent's own wash
 * there (--accent-soft, a picked row or a selected badge). Undefined for a
 * ramp means the stylesheet's step holds and nothing needs setting, which is
 * the case for every preset.
 *
 * Each starts from the stylesheet's own step in OKLab (oklab.ts) and, should
 * that fall short, goes on in sRGB: the light ink toward black, the dark ink
 * toward white.
 */
export function accentInks(hex: string): { light: string | undefined; dark: string | undefined } {
  if (!validHex(hex)) return { light: undefined, dark: undefined };
  const accent = rgb(hex);
  const light = rgb(darkenTo(hex, INK_LIGHTNESS.light));
  const dark = rgb(lightenTo(hex, INK_LIGHTNESS.dark));
  const lightCard = rgb(stoneOf(hex, ...STONE.lightCard));
  const darkCard = rgb(stoneOf(hex, ...STONE.darkCard));
  // The wash darkens the light card and lightens the dark one, so it is the
  // tighter ground on either ramp.
  const lightWash = mix(lightCard, accent, SOFT_SHARE).map(Math.round) as Rgb;
  const darkWash = mix(darkCard, accent, SOFT_SHARE).map(Math.round) as Rgb;
  const reads = (ink: Rgb, card: Rgb, wash: Rgb) => Math.min(ratio(ink, card), ratio(ink, wash)) >= MIN_TEXT_CONTRAST;
  return {
    light: reads(light, lightCard, lightWash) ? undefined : pushed(light, rgb(BLACK), lightWash),
    dark: reads(dark, darkCard, darkWash) ? undefined : pushed(dark, rgb(WHITE), darkWash),
  };
}

/**
 * The share of the accent in a selection's tint on each ramp, as tokens.css
 * sets it in --select-share-light and --select-share-dark.
 */
export const SELECT_SHARE = { light: 0.36, dark: 0.3 } as const;

/**
 * The share of the accent in a selection's tint on each ramp, where the
 * stylesheet's share would take the text colour on it under 4.5:1: the largest
 * share that keeps it there, rounded down to half a percent. The tint is
 * measured on the deepest ground it lies on, a chip's surface2 on the light
 * ramp, where a chosen segment in a groove is lifted onto the card, and the
 * groove's surface3 on the dark ones. Undefined means the stylesheet's share
 * holds, as it does for every preset.
 */
export function accentSelectShares(hex: string): { light: number | undefined; dark: number | undefined } {
  if (!validHex(hex)) return { light: undefined, dark: undefined };
  const accent = rgb(hex);
  const share = (ground: Rgb, text: Rgb, start: number) => {
    const reads = (s: number) => ratio(text, mix(ground, accent, s).map(Math.round) as Rgb) >= MIN_TEXT_CONTRAST;
    if (reads(start)) return undefined;
    let s = start;
    while (s > 0 && !reads(s)) s = Math.round((s - 0.005) * 1000) / 1000;
    return Math.max(s, 0);
  };
  return {
    light: share(rgb(stoneOf(hex, ...STONE.lightSurface2)), rgb(stoneOf(hex, ...STONE.lightText)), SELECT_SHARE.light),
    dark: share(rgb(stoneOf(hex, ...STONE.darkSurface3)), rgb(stoneOf(hex, ...STONE.darkText)), SELECT_SHARE.dark),
  };
}

// The hover's step, color-mix(accent 85%, text) in tokens.css.
const HOVER_STEP = 0.15;

/** The least contrast between a control's resting fill and its hovered one, so a hover always shows. */
export const MIN_HOVER_STEP = 1.08;

/**
 * The hover of an accent fill on each ramp, where the stylesheet's step toward
 * the text colour would take the fill's ink under 4.5:1 or barely move the
 * fill. The first happens on the mid-tones, where the ink only just clears the
 * fill: a grey such as #777777 carries a black ink, and on the light ramp its
 * hover darkens toward that black. The second happens where the accent is
 * already close to the text colour, as a light accent is on the dark ramp. The
 * hover then takes the same step away from the ink, or toward it where that
 * moves the fill too little, keeping the ink at 4.5:1. Undefined means the
 * stylesheet's step holds.
 */
export function accentHovers(hex: string): { light: string | undefined; dark: string | undefined } {
  if (!validHex(hex)) return { light: undefined, dark: undefined };
  const fill = rgb(hex);
  const ink = rgb(contrastOn(hex));
  const away = luminance(ink) > luminance(fill) ? rgb(BLACK) : rgb(WHITE);
  const step = (to: Rgb) => mix(fill, to, HOVER_STEP).map(Math.round) as Rgb;
  const reads = (c: Rgb) => ratio(ink, c) >= MIN_TEXT_CONTRAST;
  const shows = (c: Rgb) => ratio(fill, c) >= MIN_HOVER_STEP;
  const hover = (text: string) => {
    if (reads(step(rgb(text))) && shows(step(rgb(text)))) return undefined;
    const steps = [step(away), step(ink)].filter(reads);
    return hexOf(steps.find(shows) ?? steps[0] ?? step(away));
  };
  return { light: hover(stoneOf(hex, ...STONE.lightText)), dark: hover(stoneOf(hex, ...STONE.darkText)) };
}
