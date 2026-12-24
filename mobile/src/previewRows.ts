import { actionLanes, type Lanes, type Mark } from "../../web/src/lib/actionLanes.ts";
import { actionName } from "../../web/src/lib/actionName.ts";
import { moveWay } from "../../web/src/lib/actionWay.ts";
import { canFlip, flippedLanes, turned } from "../../web/src/lib/flip.ts";
import type { Action, SideVersion } from "./api";

type Side = "left" | "right";

/** What a tap on a row's arrow makes of the row. */
export type Step = "turn" | "leaveOut" | "plan";

/** One line of the preview's table: the two sides with the way between them, then the file. */
export interface PreviewRow {
  action: Action;
  /** What happened on each side and the way between them, as the web's preview has them. */
  lanes: Lanes;
  name: string;
  folder: string;
  /** The two names a move goes between, empty for a change that keeps its name. */
  way: string;
  /** The version each side holds, left first. */
  versions: { side: Side; version: SideVersion }[];
  turnable: boolean;
  turned: boolean;
  /** A deletion that only runs once it is ticked. */
  waits: boolean;
  /** Left out of the run by its arrow. */
  out: boolean;
  next?: Step;
}

/**
 * The plan as table rows, conflicts first since nothing settles them by
 * itself. `twoWay` offers the arrow for turning: a one-way job never writes
 * to its source, and a turned row would. `waiting` names the deletions to
 * confirm, `off` the rows left out.
 */
export function previewRows(
  actions: Action[],
  flipped: Set<string>,
  twoWay: boolean,
  waiting: Set<string> = new Set(),
  off: Set<string> = new Set(),
): PreviewRow[] {
  const ordered = [...actions.filter((a) => a.kind === "conflict"), ...actions.filter((a) => a.kind !== "conflict")];
  return ordered.map((action) => {
    const turnable = twoWay && action.kind !== "conflict" && canFlip(action);
    const on = turnable && flipped.has(action.path);
    const lanes = lanesOf(action, on);
    const waits = waiting.has(action.path);
    const out = !waits && off.has(action.path);
    const path = actionName(action);
    const cut = path.lastIndexOf("/");
    return {
      action,
      lanes,
      name: path.slice(cut + 1),
      folder: cut > 0 ? path.slice(0, cut) : "",
      way: moveWay(on ? turned(action) : action),
      versions: versionsOf(action),
      turnable,
      turned: on,
      waits,
      out,
      next: nextStep(turnable, on, waits, out),
    };
  });
}

/** A row that waits for its tick is left out by that tick, so its arrow only turns it. */
function nextStep(turnable: boolean, turned: boolean, waits: boolean, out: boolean): Step | undefined {
  if (waits) return turnable ? "turn" : undefined;
  if (out) return "plan";
  return turnable && !turned ? "turn" : "leaveOut";
}

/** The turned rows and the ones left out after a tap on the arrow of `path`. */
export function stepRow(
  path: string,
  step: Step,
  flipped: Set<string>,
  off: Set<string>,
): { flipped: Set<string>; off: Set<string> } {
  const next = { flipped: new Set(flipped), off: new Set(off) };
  const turning = step === "turn" && !flipped.has(path);
  next.flipped.delete(path);
  next.off.delete(path);
  if (turning) next.flipped.add(path);
  if (step === "leaveOut") next.off.add(path);
  return next;
}

/**
 * The web's columns for the row. A reason without a side, such as a mirror's,
 * marks neither, so the kind names the change on the side it comes from.
 */
function lanesOf(action: Action, on: boolean): Lanes {
  const lanes = on ? flippedLanes(action) : actionLanes(action);
  if (lanes.arrow === "conflict" || lanes.left || lanes.right) return lanes;
  return { ...lanes, [lanes.arrow === "toLeft" ? "right" : "left"]: byKind(action) };
}

function byKind(action: Action): Mark {
  switch (action.kind) {
    case "delete":
    case "trash":
    case "rmdir":
      return "deleted";
    case "move":
    case "relocate":
      return "renamed";
    default: {
      // A copy over a file the other side already holds changes it.
      const to = action.to === "left" || action.to === "right" ? action.to : undefined;
      return to && action[to] ? "changed" : "new";
    }
  }
}

function versionsOf(action: Action): PreviewRow["versions"] {
  const held = (side: Side) => {
    const version = action[side];
    return version ? [{ side, version }] : [];
  };
  return [...held("left"), ...held("right")];
}
