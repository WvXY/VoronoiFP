// Four by four generated atlas. Each 512 px viewer cell has a wrapped 8 px gutter
// for bilinear filtering. Surface colors are relative to neutral gray (0.8);
// flooring, prints and alpha-tested plant cutouts keep their original colors.
export const surface = {
  // Mesh ID zero means untextured. Only the floor painter samples cell zero.
  oak: 0,
  lawn: 1,
  asphalt: 2,
  limestone: 3,
  paving: 4,
  plaster: 5,
  linen: 6,
  timber: 7,
  roof: 8,
  stone: 9,
  prints: 10,
  tree: 11,
  cypress: 12,
  hedge: 13,
  grass: 14,
  flowers: 15,
} as const
export const cell = 512,
  inset = 8,
  span = cell - 2 * inset

// Ultra stills double the texel density, including the filtering gutters.
// The packed UVs and metres per repeat are independent of this scale.
export function atlasLayout(scale: number) {
  return { cell: cell * scale, inset: inset * scale, span: span * scale, width: 4 * cell * scale }
}
export const skyWidth = 1200,
  skyHeight = 756,
  horizon = 0.935
// World metres per repeat. UVs for cutouts cover exactly one cell.
export const repeat = [1.65, 2.6, 1.4, 1.85, 2, 1.2, 0.41, 1.25, 1.4, 1.3]

// Each half of the roof cell holds one course. Keep the profile aligned to
// the actual joints, including partial tiles cut by a hip or a courtyard.
export const roofColumns = 4
export function roofUV(column: number, downhill: number, slate = false) {
  return { x: column / roofColumns, y: ((slate ? 1 : 0) + downhill) / 2 }
}
