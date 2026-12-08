import { GLYPH_STYLES, type GlyphStyle } from './glyphStyle'
import { LAYOUTS, LIGHT_STORED, SHAPES_STORED, type Layout, type Light, type Shape } from './appearance'

/**
 * What appearance.ts cached for the first paint. The app starts from it too,
 * or its defaults would overwrite the stored look on every load.
 */
export function storedLook(): { shape?: Shape; accent?: string; light?: Light; glyphs?: GlyphStyle; layout?: Layout } {
  try {
    const raw = localStorage.getItem('glim-appearance')
    if (!raw) return {}
    const { shape, accent, light, glyphs, layout } = JSON.parse(raw) as {
      shape?: Shape
      accent?: string
      light?: Light
      glyphs?: GlyphStyle
      layout?: Layout
    }
    return {
      shape: shape && SHAPES_STORED.includes(shape) ? shape : undefined,
      accent,
      light: light && LIGHT_STORED.includes(light) ? light : undefined,
      glyphs: glyphs && GLYPH_STYLES.includes(glyphs) ? glyphs : undefined,
      layout: layout && LAYOUTS.includes(layout) ? layout : undefined,
    }
  } catch {
    return {}
  }
}
