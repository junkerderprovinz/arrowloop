/**
 * GlimStone's order for the Components card with ParleyPort second to last and
 * GlimStone always at the bottom, the installer included: rows takes the
 * output of componentRows. The pairing kit is shared by the whole family of
 * apps, so it stands next to the design language rather than among the tools.
 */
export function componentOrder<Row extends { name: string; kind?: string }>(rows: Row[]): Row[] {
  const place = (row: Row) => (row.kind === 'design' ? 2 : row.name === 'ParleyPort' ? 1 : 0)
  return [0, 1, 2].flatMap((at) => rows.filter((row) => place(row) === at))
}
