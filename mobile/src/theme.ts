// GlimStone's design tokens for React Native. The values are copied from
// web/src/tokens.css, which are CSS custom properties; the accent presets and
// the rainbow are plain data and imported directly.

import { I18nManager } from "react-native";

import { DEFAULT_SHAPE, type Shape } from "../../web/src/lib/appearance";
import { accentInks } from "../../web/src/lib/contrast";
import { darkenTo, INK_LIGHTNESS, lightenTo, stoneOf } from "../../web/src/lib/oklab";

export { ACCENTS, DEFAULT_ACCENT, RAINBOW, SYSTEM_ACCENT, contrastOn, rainbowAt, resolveAccent } from "../../web/src/lib/appearance";

export type Scheme = "dark" | "light";

export interface Palette {
  background: string;
  surface: string;
  surface2: string;
  surface3: string;
  hover: string;
  border: string;
  text: string;
  textSub: string;
  textMuted: string;
  /** Each status has an ink for text on the page and a solid for fills; on
   *  the light theme the ink is darker. */
  infoInk: string;
  infoSolid: string;
  okInk: string;
  okSolid: string;
  failInk: string;
  failSolid: string;
  warnInk: string;
  warnSolid: string;
  neutralInk: string;
  neutralSolid: string;
  /** The dimming behind a floating window, GlimStone's `--glim-scrim`. A phone
   *  has no backdrop blur, so this carries the whole separation. */
  scrim: string;
}

/** A stone step as tokens.css writes it: the OKLab lightness, and the share of the accent's chroma with its cap. */
type Step = [lightness: number, share: number, cap: number];

/** The share and cap most steps take. */
const SHARE = [0.07, 0.011] as const;

interface Ramp {
  background: Step | string;
  surface: Step;
  surface2: Step;
  surface3: Step;
  border: Step;
  text: Step;
  textSub: Step;
  textMuted: Step;
  /** The lightness the one hover takes, with a fixed share of the accent's chroma. */
  hover: number;
}

const RAMPS: Record<Scheme | "oled", Ramp> = {
  dark: {
    background: [0.175, ...SHARE],
    surface: [0.235, ...SHARE],
    surface2: [0.29, ...SHARE],
    surface3: [0.36, ...SHARE],
    border: [0.3, ...SHARE],
    text: [0.95, 0.03, 0.005],
    textSub: [0.8, 0.05, 0.009],
    textMuted: [0.67, ...SHARE],
    hover: 0.345,
  },
  light: {
    background: [0.975, 0.03, 0.005],
    surface: [0.997, 0.01, 0.002],
    surface2: [0.955, 0.03, 0.005],
    surface3: [0.905, 0.035, 0.006],
    border: [0.905, 0.035, 0.006],
    text: [0.2, 0.05, 0.009],
    textSub: [0.43, ...SHARE],
    textMuted: [0.52, ...SHARE],
    hover: 0.885,
  },
  // GlimStone's rule 43: every surface one stone step down on true black, the
  // text and the state colours as dark has them.
  oled: {
    background: "#000000",
    surface: [0.175, ...SHARE],
    surface2: [0.235, ...SHARE],
    surface3: [0.29, ...SHARE],
    border: [0.235, ...SHARE],
    text: [0.95, 0.03, 0.005],
    textSub: [0.8, 0.05, 0.009],
    textMuted: [0.67, ...SHARE],
    hover: 0.27,
  },
};

const HOVER_CHROMA = 0.22;

/** The state colours of tokens.css as hex, which keep their hue whatever the accent. */
const STATES: Record<Scheme, Omit<Palette, keyof Ramp | "scrim">> = {
  dark: {
    infoInk: "#FCC419",
    infoSolid: "#FCC419",
    okInk: "#78d694",
    okSolid: "#78d694",
    failInk: "#fb9795",
    failSolid: "#f68482",
    warnInk: "#fb9d59",
    warnSolid: "#fb9d59",
    neutralInk: "#a8a8a8",
    neutralSolid: "#8d8d8d",
  },
  light: {
    infoInk: "#7c5e07",
    infoSolid: "#A87D00",
    okInk: "#176938",
    okSolid: "#1a763f",
    failInk: "#a92227",
    failSolid: "#be2e31",
    warnInk: "#904607",
    warnSolid: "#b2580b",
    neutralInk: "#6f6f6f",
    neutralSolid: "#8d8d8d",
  },
};

/**
 * The palette on the stone of `accent`: each step takes a faint share of the
 * accent's hue, so a saturated accent warms or cools the ground and a grey one
 * leaves it grey, as the browser draws it.
 */
export function paletteFor(kind: Scheme | "oled", accent: string): Palette {
  const ramp = RAMPS[kind];
  const at = (step: Step | string) => (typeof step === "string" ? step : stoneOf(accent, ...step));
  return {
    ...STATES[kind === "light" ? "light" : "dark"],
    background: at(ramp.background),
    surface: at(ramp.surface),
    surface2: at(ramp.surface2),
    surface3: at(ramp.surface3),
    border: at(ramp.border),
    text: at(ramp.text),
    textSub: at(ramp.textSub),
    textMuted: at(ramp.textMuted),
    hover: stoneOf(accent, ramp.hover, HOVER_CHROMA, Infinity),
    scrim: kind === "light" ? "rgba(0, 0, 0, 0.42)" : "rgba(0, 0, 0, 0.5)",
  };
}


/**
 * The About card's brand marks per theme, adjusted from the published brand
 * colours to reach the 3:1 a graphic needs: the published Buy Me a Coffee
 * yellow reads 1.14:1 on the light surface, PayPal's navy fails on the dark
 * one. The mail button takes the accent, and the manual's book the yellow of
 * the README's docs button, which is the coffee button's.
 */
export const BRAND: Record<Scheme, Record<"coffee" | "docs" | "paypal" | "bitcoin" | "github", string>> = {
  dark: { coffee: "#ffdd00", docs: "#ffdd00", paypal: "#4fb5f0", bitcoin: "#f7931a", github: "#ffffff" },
  light: { coffee: "#8a6d00", docs: "#8a6d00", paypal: "#003087", bitcoin: "#a85d00", github: "#181717" },
};

/**
 * The brands' own colours, which a README button fills with while pressed,
 * and the ink that holds on each; the values of GlimStone's `.glim-tile-*`.
 */
export const TILE = {
  coffee: { color: "#ffdd00", ink: "#0d0c22" },
  docs: { color: "#ffdd00", ink: "#161616" },
  paypal: { color: "#003087", ink: "#ffffff" },
  bitcoin: { color: "#f7931a", ink: "#161616" },
  github: { color: "#181717", ink: "#ffffff" },
  discord: { color: "#5865f2", ink: "#ffffff" },
  windows: { color: "#0078d4", ink: "#ffffff" },
  apple: { color: "#6e6e73", ink: "#ffffff" },
  linux: { color: "#fcc624", ink: "#161616" },
  flatpak: { color: "#4a90d9", ink: "#ffffff" },
  docker: { color: "#1d63ed", ink: "#ffffff" },
  zip: { color: "#4d5562", ink: "#ffffff" },
  unraid: { color: "#f15a2c", ink: "#ffffff" },
};

/**
 * The platform marks' colours at rest, GlimStone's `--brand-*`: the dark theme
 * lifts the Windows blue a dark tile would swallow.
 */
export const PLATFORM: Record<Scheme, { windows: string; docker: string; flatpak: string }> = {
  dark: { windows: "#2b88d8", docker: "#2396ed", flatpak: "#4a90d9" },
  light: { windows: "#0078d4", docker: "#2396ed", flatpak: "#4a90d9" },
};

/**
 * The accent as text on a theme: tokens.css's `--accent-ink`, the accent moved
 * to the theme's OKLab ink step, and where that would fall short of 4.5:1, as a
 * picked or a system colour can, pushed on by GlimStone's contrast engine.
 */
export function inkFor(hex: string, scheme: Scheme): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  return accentInks(hex)[scheme] ?? (scheme === "light" ? darkenTo(hex, INK_LIGHTNESS.light) : lightenTo(hex, INK_LIGHTNESS.dark));
}

/**
 * `color-mix(in srgb, base, over share)` for two #rrggbb colours, since React
 * Native has no color-mix.
 */
export function mixHex(base: string, over: string, share: number): string {
  const rgb = (hex: string) => {
    const n = parseInt(/^#([0-9a-fA-F]{6})$/.exec(hex)?.[1] ?? "000000", 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const a = rgb(base);
  const b = rgb(over);
  const mixed = a.map((c, i) => Math.round(c + (b[i]! - c) * share));
  return `#${((mixed[0]! << 16) | (mixed[1]! << 8) | mixed[2]!).toString(16).padStart(6, "0")}`;
}

/** A translucent wash of a colour, as rgba since React Native has no color-mix. */
export function softOn(hex: string, alpha = 0.14): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return "transparent";
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * GlimStone's six type sizes, one per role and the same numbers as the web's
 * --text-* tokens: the status head, an emphasised title, a group's title on a
 * card, body text, the sub-line beside or under a name, and the notch and meta
 * size.
 */
export const text = {
  status: 22,
  title: 16,
  section: 15,
  body: 14,
  subline: 13,
  meta: 12,
} as const;

/** Spacing in the web's 4px steps. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export interface Radii {
  card: number;
  control: number;
  pill: number;
}

/**
 * Corner radii per shape setting, from tokens.css at a 16px root. `soft`
 * flattens pills as well, or switches and badges would ignore the setting.
 * `leaf` rounds only two opposite corners, which cornersFor takes care of.
 */
export const RADII: Record<Shape, Radii> = {
  round: { card: 24, control: 16, pill: 9999 },
  soft: { card: 12, control: 6, pill: 6 },
  square: { card: 0, control: 0, pill: 0 },
  leaf: { card: 20, control: 12, pill: 18 },
};

export function radiusFor(shape: string): Radii {
  return RADII[shape as Shape] ?? RADII[DEFAULT_SHAPE];
}

export interface Corners {
  borderRadius: number;
  borderTopLeftRadius?: number;
  borderTopRightRadius?: number;
  borderBottomLeftRadius?: number;
  borderBottomRightRadius?: number;
}

/**
 * The corner style for each radius, to spread into a style. The leaf rounds
 * the top left and bottom right corners on screen in every language. React
 * Native mirrors left and right corner styles in a right-to-left layout, so
 * there the other diagonal is the one set to zero.
 */
export function cornersFor(shape: string): Record<keyof Radii, Corners> {
  const r = radiusFor(shape);
  const mirrored = I18nManager.isRTL && I18nManager.doLeftAndRightSwapInRTL;
  const round = (borderRadius: number): Corners => {
    if (shape !== "leaf") return { borderRadius };
    return mirrored
      ? { borderRadius, borderTopLeftRadius: 0, borderBottomRightRadius: 0 }
      : { borderRadius, borderTopRightRadius: 0, borderBottomLeftRadius: 0 };
  };
  return { card: round(r.card), control: round(r.control), pill: round(r.pill) };
}

/**
 * Holds a floating menu against the end edge of a button measured with
 * measureInWindow, whose numbers are physical, so in a right-to-left layout it
 * opens from the button's left edge over the screen. React Native swaps `left`
 * and `right` there, as cornersFor notes.
 */
export function endEdge(x: number, width: number, screenWidth: number): { left?: number; right?: number } {
  const rtl = I18nManager.isRTL;
  const offset = Math.max(space.sm, rtl ? x : screenWidth - (x + width));
  const mirrored = rtl && I18nManager.doLeftAndRightSwapInRTL;
  return rtl && !mirrored ? { left: offset } : { right: offset };
}

/** Android's minimum touch target. */
export const TOUCH = 48;
