// The step pictures come together as GlimStone's depth pictures do: each part
// is a layer that arrives from its own depth while the picture tilts back flat
// (`.al-depth` in index.css), and the scene ends on a few glints around its
// badge.
import type { CSSProperties, ReactNode } from 'react'

export type Depth = 1 | 2 | 3 | 4 | 5 | 6 | 7

/** A part of a step picture, `z` layers deep: the deeper, the further it travels. */
export function Layer({ z, children, ...rest }: { z: Depth; children: ReactNode; 'data-part'?: string; 'data-art'?: string }) {
  return (
    <g className={`al-depth-layer al-z${z}`} {...rest}>
      {children}
    </g>
  )
}

/** A four-pointed glint of radius 1, scaled where it is used. */
const GLINT = 'M0 -1Q.14 -.14 1 0Q.14 .14 0 1Q-.14 .14 -1 0Q-.14 -.14 0 -1Z'

/** Where the glints sit round a badge 120 units wide, and how big each is. */
const GLINTS: [x: number, y: number, r: number][] = [
  [-67, -12, 5.5],
  [66, -10, 4.5],
  [-58, 16, 3.5],
  [72, 13, 3],
]

/** The glints that light up as the badge lands, one after the other. */
export function Glints() {
  return GLINTS.map(([x, y, r], k) => (
    <g key={k} transform={`translate(${x} ${y}) scale(${r})`}>
      <path className="al-depth-glint" d={GLINT} style={{ '--glint': k } as CSSProperties} />
    </g>
  ))
}
