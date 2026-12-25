// A window on another instance runs in an origin of its own, where it can read
// neither what this device chose nor keep a choice, and a frame or web view may
// report a light device on a dark one. So whoever opens the window names the
// look it shows in the window's address.

export const THEME_KEY = 'arrowloop.theme'
export const LANG_KEY = 'arrowloop.lang'

export interface WindowLook {
  theme: 'dark' | 'light'
  oled: boolean
  lang: string
}

/** The end of a window's address that names the look it opens in. */
export function lookFragment({ theme, oled, lang }: WindowLook): string {
  return `#theme=${theme}&lang=${lang}${oled ? '&oled=1' : ''}`
}

/** What a window's address names, under the keys the page keeps its choices by. */
export function handedLook(hash: string): Record<string, string> {
  const given = new URLSearchParams(hash.slice(1))
  const kept: Record<string, string> = {}
  for (const [name, key] of [
    ['theme', THEME_KEY],
    ['lang', LANG_KEY],
    ['oled', 'glim-oled'],
  ] as const) {
    const value = given.get(name)
    if (value) kept[key] = value
  }
  return kept
}
