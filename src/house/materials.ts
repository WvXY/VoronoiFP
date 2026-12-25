// Four by four prefiltered atlas. Each 512 px cell has a wrapped 8 px gutter
// for bilinear filtering. Surface colors are relative to neutral gray (0.8);
// flooring, prints and alpha-tested plant cutouts keep their original colors.
export const surface = {
  lawn: 1,
  oak: 2,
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
// World metres per repeat. UVs for cutouts cover exactly one cell.
export const repeat = [1, 2.6, 1.65, 1.85, 2, 1.2, 0.41, 1.25, 1.4, 1.3]

let cached: Promise<HTMLCanvasElement | null> | undefined
export function loadMaterials() {
  return (cached ??= decode())
}

async function decode() {
  const image = new Image()
  image.src = new URL('./surfaces.webp', import.meta.url).href
  try {
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    canvas.getContext('2d')!.drawImage(image, 0, 0)
    return canvas
  } catch {
    // Geometry, lights and plan colors still work if textures are unavailable.
    return null
  }
}
