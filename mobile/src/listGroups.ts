import { hueOf, ownColor } from "../../web/src/lib/jobGroups.ts";

// The colours of the job list's groups and jobs, and where a carried job
// lands on a group's heading, as plain functions the tests reach without
// React Native.

/** The colour a job or a group chose, from the palette in use or mixed, or undefined for none. */
export function chosenHue(color: string | undefined, palette: readonly string[]): string | undefined {
  const mixed = ownColor(color);
  if (mixed) return mixed;
  const at = hueOf(color);
  return at === undefined || palette.length === 0 ? undefined : palette[at % palette.length];
}

/**
 * The item at height `y` of the list that takes the held one, found where it
 * shows, its slot moved by the offset it slid aside by, or null.
 */
export function takerAt(
  slots: ReadonlyMap<string, { y: number; height: number }>,
  offsets: ReadonlyMap<string, number>,
  ids: readonly string[],
  held: string,
  y: number,
  takes: (held: string, over: string) => boolean,
): string | null {
  for (const id of ids) {
    const slot = slots.get(id);
    if (id === held || !slot) continue;
    const top = slot.y + (offsets.get(id) ?? 0);
    if (y >= top && y <= top + slot.height) return takes(held, id) ? id : null;
  }
  return null;
}
