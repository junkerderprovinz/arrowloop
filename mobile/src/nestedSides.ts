import type { JobConfig } from "./api";

type Sides = Pick<JobConfig, "left" | "right" | "exclude" | "include" | "excludeSets" | "includeSets">;

/**
 * Finds a side on the phone that lies inside the other, mirroring the check in
 * internal/job/job.go, which is what actually refuses the job. It answers
 * only where it can be sure: a pattern with a wildcard, an inclusion or a
 * shared list may keep the inner folder out, and the engine decides those.
 */
export function nestedSide(job: Sides): { spot: "left" | "right"; folder: string } | null {
  const left = folder(job.left);
  const right = folder(job.right);
  if (!left || !right) return null;
  const inRight = below(left, right);
  const inLeft = below(right, left);
  const found = inRight ? { spot: "right" as const, folder: inRight } : inLeft ? { spot: "left" as const, folder: inLeft } : null;
  if (!found) return null;
  if (job.include?.length || job.excludeSets?.length || job.includeSets?.length) return null;
  const exclude = (job.exclude ?? []).map((p) => p.trim()).filter(Boolean);
  return exclude.some((p) => unsure(p) || keepsOut(p, found.folder)) ? null : found;
}

/** A folder on the phone without its trailing separators, or undefined for a target. */
function folder(side: string | undefined): string | undefined {
  const path = (side ?? "").trim();
  if (!path.startsWith("/")) return undefined;
  return path.replace(/\/+$/, "") || "/";
}

/** Where inner lies below outer, or undefined where it does not. */
function below(outer: string, inner: string): string | undefined {
  const prefix = outer === "/" ? "/" : `${outer}/`;
  return inner.startsWith(prefix) && inner.length > prefix.length ? inner.slice(prefix.length) : undefined;
}

/** Whether a pattern may match more than its letters say, which only the engine works out. */
function unsure(pattern: string): boolean {
  const name = literal(pattern);
  return /[*?]/.test(name) || !name.replace(/^\/+/, "");
}

/** A pattern without the ending that makes it name a folder's whole contents. */
function literal(pattern: string): string {
  return pattern.replace(/\/\*\*$/, "").replace(/\/$/, "");
}

/**
 * Whether a pattern without wildcards hides the folder at rel or one above it.
 * A bare name, with or without a trailing slash, matches at any depth; any
 * other slash ties it to the top, as in internal/filter.
 */
function keepsOut(pattern: string, rel: string): boolean {
  const name = literal(pattern);
  const segments = rel.split("/");
  if (!pattern.startsWith("/") && !pattern.replace(/\/$/, "").includes("/")) return segments.includes(name);
  const rooted = name.replace(/^\/+/, "");
  return rel === rooted || rel.startsWith(`${rooted}/`);
}
