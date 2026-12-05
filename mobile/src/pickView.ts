import { targetId } from "../../web/src/lib/outOfReach.ts";
import { labelledSide } from "../../web/src/lib/targetLabels.ts";

/** The target that did not answer and the folder that was asked for on it. */
export type Silent = { id: string; path: string } | null;

/**
 * Where the phone's picker turns when the folder it opened on cannot be read,
 * or undefined to stay. A target that did not answer is not asked again for
 * its top, which would only keep the picker waiting a second time.
 */
export function fallbackFor(start: string | undefined, within: string, silent: string | undefined): string | undefined {
  if (!start || start === within) return undefined;
  if (silent !== undefined && targetId(within) === silent) return undefined;
  return within;
}

/**
 * The place that heads the picker, empty for the top, and whether its folder
 * list stands. While nothing has been listed beside a target that did not
 * answer, the picker names that target, since an empty top would read as a
 * place without folders.
 */
export function pickView(s: { at: string; opening: string | null; silent: Silent; busy: boolean; entries: number }): {
  place: string;
  list: boolean;
} {
  if (s.opening !== null) return { place: labelledSide(s.opening), list: true };
  if (s.silent && !s.busy && !s.at && s.entries === 0) return { place: labelledSide(s.silent.path), list: false };
  return { place: labelledSide(s.at), list: true };
}
