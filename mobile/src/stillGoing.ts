/** What was heard of the runs the engine still lists as running, the rest dropped. */
export function stillGoing<P>(heard: Record<string, P>, running: readonly string[]): Record<string, P> {
  return Object.fromEntries(Object.entries(heard).filter(([job]) => running.includes(job)));
}
