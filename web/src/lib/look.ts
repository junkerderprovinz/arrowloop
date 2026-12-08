import { applyGlyphs, GLYPH_STYLES, type GlyphStyle } from './glyphStyle'
import {
  applyAccent,
  applyLayout,
  applyLight,
  applyShape,
  applyTone,
  applyToneStrength,
  cacheAppearance,
  LAYOUTS,
  LIGHT_STORED,
  SHAPES_STORED,
  TONE_STRENGTHS,
  type Layout,
  type Light,
  type RainbowState,
  type Shape,
  type ToneStrength,
} from './appearance'
import { validHex } from './contrast'

/** The looks the app keeps for the whole page. */
export interface Look {
  shape: Shape
  accent: string
  rainbow: RainbowState
  light: Light
  glyphs: GlyphStyle
  layout: Layout
  /** The ground tone, or none while the stone follows the accent. */
  tone: string | undefined
  toneStrength: ToneStrength
}

/**
 * What appearance.ts cached for the first paint. The app starts from it too,
 * or its defaults would overwrite the stored look on every load.
 */
export function storedLook(): Partial<Omit<Look, 'rainbow'>> {
  try {
    const raw = localStorage.getItem('glim-appearance')
    if (!raw) return {}
    const { shape, accent, light, glyphs, layout, tone, toneStrength } = JSON.parse(raw) as Partial<Record<keyof Look, string>>
    return {
      shape: SHAPES_STORED.find((s) => s === shape),
      accent,
      light: LIGHT_STORED.find((l) => l === light),
      glyphs: GLYPH_STYLES.find((g) => g === glyphs),
      layout: LAYOUTS.find((l) => l === layout),
      tone: validHex(tone) ? tone : undefined,
      toneStrength: TONE_STRENGTHS.find((s) => s === toneStrength),
    }
  } catch {
    return {}
  }
}

/** Puts the look on the page and caches it, so the next load opens in it. */
export function applyLook(look: Look): void {
  applyShape(look.shape)
  applyAccent(look.accent)
  applyLight(look.light)
  applyGlyphs(look.glyphs)
  applyLayout(look.layout)
  applyToneStrength(look.toneStrength)
  applyTone(look.tone)
  const { shape, accent, rainbow, light, glyphs, layout, tone, toneStrength } = look
  cacheAppearance(shape, accent, rainbow, undefined, light, glyphs, layout, tone, toneStrength)
}
