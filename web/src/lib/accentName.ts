import type { Translate, TranslationKey } from './i18n.data'

/** An accent preset by its name in the reader's language, for its swatch's label. */
export function accentName(t: Translate, preset: { name: string }): string {
  return t(`color.${preset.name.toLowerCase()}` as TranslationKey)
}
