import type { Point, Segment } from './geometry.ts'

// Backpropagate a force at a Voronoi vertex through the intersection of
// the i/j bisector and a second bisector or fixed outline segment.
export function pullback(
  p: Point,
  i: number,
  j: number,
  k: number,
  gx: number,
  gy: number,
  outline: Point[],
  xy: number[],
  grad: number[],
  dw?: number[],
) {
  const x = xy[2 * i],
    y = xy[2 * i + 1],
    ux = xy[2 * j] - x,
    uy = xy[2 * j + 1] - y
  let vx, vy
  if (k < 0) {
    const a = outline[-k - 1],
      b = outline[-k % outline.length]
    vx = a.y - b.y
    vy = b.x - a.x
  } else {
    vx = xy[2 * k] - x
    vy = xy[2 * k + 1] - y
  }
  const det = ux * vy - uy * vx
  if (Math.abs(det) < 1e-9) return
  const u = (gx * vy - gy * vx) / det,
    v = (gy * ux - gx * uy) / det
  grad[2 * i] += (p.x - x) * (k < 0 ? u : u + v)
  grad[2 * i + 1] += (p.y - y) * (k < 0 ? u : u + v)
  grad[2 * j] += u * (xy[2 * j] - p.x)
  grad[2 * j + 1] += u * (xy[2 * j + 1] - p.y)
  // A power bisector's right hand side includes (w_i - w_j)/2.
  // A shell constraint has no site weight, unlike the second bisector.
  if (dw) {
    dw[i] += (k < 0 ? u : u + v) / 2
    dw[j] -= u / 2
    if (k >= 0) dw[k] -= v / 2
  }
  if (k >= 0) {
    grad[2 * k] += v * (xy[2 * k] - p.x)
    grad[2 * k + 1] += v * (xy[2 * k + 1] - p.y)
  }
}

// For a shape integral, the jump of the integrand across an edge multiplies
// its normal velocity. Velocity is affine along the edge, so the midpoint
// integrates it exactly. Also used by the area-constrained adjoint.
export function addEdgeFlux(
  { a, b, i, j, length }: Segment,
  xy: number[],
  jump: number,
  grad: number[],
  dw?: number[],
) {
  const x = (a.x + b.x) / 2,
    y = (a.y + b.y) / 2
  const w = (jump * length) / Math.hypot(xy[2 * i] - xy[2 * j], xy[2 * i + 1] - xy[2 * j + 1])
  grad[2 * i] += w * (x - xy[2 * i])
  grad[2 * i + 1] += w * (y - xy[2 * i + 1])
  grad[2 * j] += w * (xy[2 * j] - x)
  grad[2 * j + 1] += w * (xy[2 * j + 1] - y)
  if (dw) {
    dw[i] += w / 2
    dw[j] -= w / 2
  }
}
