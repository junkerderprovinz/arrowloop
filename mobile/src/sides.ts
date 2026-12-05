import { storageRoot } from "../../web/src/lib/entryLabel.ts";
import { remoteOf } from "../../web/src/lib/side.data.ts";
import { targetLabel } from "../../web/src/lib/targetLabels.ts";
import type { T } from "./i18n";

export { remoteOf };

/**
 * Names a side after what it is: a plain path is on the device, `id:path` is
 * the target with that id, by its label. "Local" and "cloud" would be wrong
 * whenever both sides are folders or both are remotes.
 */
export function sideName(side: string | undefined, t: T, expect: "device" | "target" = "device"): string {
  const remote = remoteOf(side);
  if (remote) return targetLabel(remote);
  // An empty field is named after what it is for, so two empty fields do not
  // carry the same label.
  if (!side) return expect === "target" ? t("side.target") : t("side.onDevice");
  return t("side.onDevice");
}

/**
 * Names both sides for a line that sets one against the other. Two sides that
 * would carry one name, such as two folders on the device, go by their last
 * folder, and by as many parent folders as it takes when those match too:
 * "Handy/Musik" and "Ablage/Musik".
 */
export function sidePair(left: string | undefined, right: string | undefined, t: T): [string, string] {
  const a = sideName(left, t);
  const b = sideName(right, t, "target");
  if (a !== b) return [a, b];
  const x = folders(left);
  const y = folders(right);
  const root = (side: string | undefined) => {
    const key = storageRoot(side ?? "");
    return key ? t(key) : undefined;
  };
  for (let n = 1; n <= Math.max(x.length, y.length); n++) {
    const one = x.slice(-n).join("/");
    const two = y.slice(-n).join("/");
    if (one !== two) return [root(left) ?? (one || a), root(right) ?? (two || b)];
  }
  return [a, b];
}

/**
 * Names the two sides of the job called `name`. A job the list does not hold
 * gets the names of two empty sides.
 */
export function jobSides(
  jobs: { name: string; left: string; right: string }[],
  name: string,
  t: T,
): [string, string] {
  const job = jobs.find((j) => j.name === name);
  return sidePair(job?.left, job?.right, t);
}

function folders(side: string | undefined): string[] {
  const remote = remoteOf(side);
  const path = (side ?? "").slice(remote ? remote.length + 1 : 0);
  return path.split(/[/\\]/).filter(Boolean);
}
