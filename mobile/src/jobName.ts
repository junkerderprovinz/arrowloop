import { uniqueName } from "../../web/src/lib/jobCopy.data.ts";
import type { JobConfig } from "./api";

/** The last folder of a side, `target:path` or a path on the phone, or undefined at a root. */
function folderOf(side: string): string | undefined {
  const path = side.includes(":") && !side.startsWith("/") ? side.slice(side.indexOf(":") + 1) : side;
  return path.split("/").filter(Boolean).pop();
}

/**
 * The name a new job takes from its folders: the left side's last folder, or
 * the right side's while the left has none, with a number behind a name in `taken`.
 */
export function nameFromSides(left: string, right: string, taken: readonly string[] = []): string | undefined {
  const folder = folderOf(left) ?? folderOf(right);
  return folder && uniqueName(folder, taken);
}

/**
 * A new job: the engine's values for one, from the settings' `newJob`, with
 * no sides yet, and the network limits the other jobs share. An older engine
 * sends no values, and the job then starts empty.
 */
export function startingJob(newJob: unknown, name: string, limits: Partial<JobConfig> = {}): JobConfig {
  const values = newJob && typeof newJob === "object" ? (newJob as Partial<JobConfig>) : {};
  return { ...values, ...limits, name, left: "", right: "", state: "" };
}
