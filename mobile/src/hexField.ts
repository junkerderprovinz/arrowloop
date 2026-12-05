/** What the colour picker's hex field shows: the text being typed, or else the colour. */
export function hexText(typing: string | null, colour: string): string {
  return typing ?? colour.toUpperCase();
}
