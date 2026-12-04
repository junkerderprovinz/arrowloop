import type { ComponentRow } from "@glimstone/core/versionCards";
import { AGE_REPO, RCLONE_REPO } from "../../web/src/lib/donate.ts";

/** The programs the engine is built with, as rows for the Components card. */
export function toolRows(built: { rclone: string; age?: string } | null, hints: { rclone: string; age: string }): ComponentRow[] {
  if (!built) return [];
  const rows: ComponentRow[] = [{ name: "rclone", kind: "tool", hint: hints.rclone, version: built.rclone, repoUrl: RCLONE_REPO }];
  if (built.age) rows.push({ name: "age", kind: "tool", hint: hints.age, version: built.age, repoUrl: AGE_REPO });
  return rows;
}
