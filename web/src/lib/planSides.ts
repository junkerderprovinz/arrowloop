type Side = 'left' | 'right'
type Version = { path: string; size: number; mod: string }
type Planned = {
  path: string
  kind: string
  from?: string
  to?: string
  side?: string
  left?: Version
  right?: Version
}

/**
 * What a side holds of a planned change before the run. A folder and the old
 * name of a rename come without a version, so the way of the change names them.
 */
export function fileOn(action: Planned, side: Side): { path: string; version?: Version } | undefined {
  const version = action[side]
  if (version) return { path: version.path, version }
  if (action.kind === 'move') return action.side === side && action.from ? { path: action.from } : undefined
  const holds = action.from ?? action.to
  return holds === side ? { path: action.path } : undefined
}
