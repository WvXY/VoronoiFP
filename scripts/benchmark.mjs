import { example } from '../src/plans.ts'
import { defaults, evaluate, planAt } from '../src/solver/optimize.ts'
import { straighten } from '../src/solver/straighten.ts'
import { buildHouse } from '../src/house/model.ts'
import { building } from '../src/house/building.ts'
import { home } from '../src/house/camera.ts'
import { bakeLights } from '../src/house/lamps.ts'
import { pack } from '../src/house/upload.ts'
import { rasterize } from '../src/house/software.ts'
import { tracer } from '../src/house/raytrace/trace.ts'

// Time each stage independently; the last result supplies the next stage's input.
const samples = 11
function bench(name, run) {
  for (let i = 0; i < 5; i++) run()
  const times = []
  let result
  for (let i = 0; i < samples; i++) {
    const start = performance.now()
    result = run()
    times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  console.log(`${name.padEnd(30)} ${times[Math.floor(samples / 2)].toFixed(2).padStart(8)} ms`)
  return result
}

console.log(
  `Node ${process.version} ${process.platform}/${process.arch} · median of ${samples} after 5 warmups`,
)
const replay = bench('Modern House replay', example)
const plan = planAt(replay.plan, replay.frames.at(-1))
const raw = evaluate(plan, defaults)
const finish = bench('Finish walls', () => straighten(plan, raw))
const scene = { ...raw, ...finish }
const house = bench('Build and furnish house', () => buildHouse({ plan, scene }))
const mesh = bench('Cutaway mesh', () => building(house, 'Cutaway', true))
const { bytes, opaque, panes } = bench('Pack vertices', () => pack(mesh))
const { box, center } = house
const size = Math.max(box.width, box.height) + 8
const field = bench('Bake lights (512²)', () => bakeLights(mesh.lights, house, size))

// No DOM or GPU: use a constant floor texel and reuse the frame buffers like the viewer.
const floor = { width: 1, height: 1, data: new Uint8ClampedArray([219, 207, 167, 255]) }
const camera = home(house, 'Cutaway', 1.5)
const frame = { width: 600, height: 400, data: new Uint8ClampedArray(600 * 400 * 4) }
const depth = new Float32Array(600 * 400)
bench('CPU raster (600×400)', () =>
  rasterize(mesh, floor, size, center, camera, frame, depth, 'daylight', undefined, field),
)
const trace = bench('Ray tracer setup (BVH)', () =>
  tracer({ mesh: bytes, center, size, floor, field, flatTop: -1 }),
)
const view = { width: 120, height: 80, camera, look: 'daylight', lights: true, preview: true }
const pixels = new Uint8ClampedArray(view.width * view.height * 4)
bench('Ray preview (120×80)', () => trace(view)(pixels, 0, view.height))
console.log(
  `Frame ${replay.frames.length - 1} · ${house.pieces.length} pieces · ${(opaque + panes) / 3} triangles · ${mesh.lights.length} lights`,
)
