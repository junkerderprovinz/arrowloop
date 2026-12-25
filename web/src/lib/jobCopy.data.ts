/**
 * Making a copy of a job, shared by the container and the phone. Plain
 * TypeScript without React or `import.meta`, so Metro can read it.
 *
 * The copy arrives held. It points at the same two folders as its original with
 * a state database of its own, so run on the same schedule the two would
 * compare the same files against different records and undo each other's work.
 */

/** The little of a job this needs to know. Structural, because the two
 *  surfaces spell their job type differently. */
export interface CopyableJob {
  id?: string;
  name?: string;
  state?: string;
  disabled?: boolean;
}

/**
 * The copy of `source` that belongs beside it.
 *
 * `jobs` are all there are, whose names and records are taken. `suffix` is the
 * translated word for a copy and `fallback` the translated name for a job with
 * none, passed in because this file cannot reach a translator.
 */
export function jobCopy<T extends CopyableJob>(
  source: T,
  jobs: readonly { name?: string; state?: string }[],
  suffix: string,
  fallback: string,
): T {
  const name = uniqueName(`${source.name || fallback}-${suffix}`, jobs.map((j) => j.name ?? ''));
  const copy: T = {
    ...source,
    name,
    // Its own database; two jobs writing one record would delete each other's files.
    state: stateFor(name, jobs),
    disabled: true,
  };
  // A job of its own, with its own history, under the id the engine gives it.
  delete copy.id;
  return copy;
}

/**
 * A name nothing else has, counting up from the one that was wanted. Starts at
 * 2, so a lone copy is "x-copy" rather than "x-copy-1".
 */
export function uniqueName(base: string, taken: readonly string[]): string {
  let name = base;
  for (let n = 2; taken.includes(name); n++) name = `${base}-${n}`;
  return name;
}

/**
 * The state database a job called `name` starts with. No editor shows it, and
 * the engine runs no two jobs on one, so it steers clear of every one in use,
 * such as that of a job which had the name before a rename. Case does not tell
 * two apart, since the disks of Windows and macOS do not either.
 */
export function stateFor(name: string, others: readonly { state?: string }[]): string {
  const file = `state/${name.trim().replace(/[\\/:*?"<>|]/g, '-')}`;
  const taken = others.map((o) => (o.state ?? '').toLowerCase().replace(/\.db$/, ''));
  const number = uniqueName(file.toLowerCase(), taken).slice(file.toLowerCase().length);
  return `${file}${number}.db`;
}

/** Whether another job already has this one's name, which the engine refuses. */
export function nameTaken(job: { name?: string }, others: readonly { name?: string }[]): boolean {
  return Boolean(job.name) && others.some((other) => other.name === job.name);
}
