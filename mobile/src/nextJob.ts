/** A job as the choice of the next one needs it. */
interface Named {
  id?: string;
  name: string;
}

/**
 * The jobs this one can start once a run of it ends well, by id so a rename
 * keeps the chain, after the choice of none.
 */
export function nextJobOptions(jobs: Named[], self: Named, none: string): { value: string; label: string }[] {
  const others = jobs.filter((j) => j.name && (self.id ? j.id !== self.id : j.name !== self.name));
  return [{ value: "", label: none }, ...others.map((j) => ({ value: j.id ?? j.name, label: j.name }))];
}
