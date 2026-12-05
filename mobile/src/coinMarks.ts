import { CRYPTO_MARKS } from "@glimstone/core/cryptoMarks";

const MARK_INK = /var\(--mark-ink, (?:light-dark\((#[0-9a-fA-F]{6}), (#[0-9a-fA-F]{6})\)|(#[0-9a-fA-F]{6}))\)/g;

/**
 * GlimStone's mark for a coin as plain SVG, or undefined for a coin it has none
 * for. react-native-svg cannot resolve custom properties or `light-dark()`, so
 * the colour is written in: the brand's own for the scheme, or `ink` where the
 * tile is chosen or lit.
 */
export function coinMarkXml(coin: string, scheme: "dark" | "light", ink?: string): string | undefined {
  const mark = (CRYPTO_MARKS as Record<string, { svg: string } | undefined>)[coin];
  if (!mark) return undefined;
  return mark.svg.replace(MARK_INK, (_, light: string, dark: string, own: string) =>
    ink ?? own ?? (scheme === "dark" ? dark : light),
  );
}
