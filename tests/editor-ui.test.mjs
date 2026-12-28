import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'
import { rectangle } from '../src/plans.ts'
import { inspect } from '../src/doors/trace.ts'
import { defaults, evaluate } from '../src/solver/optimize.ts'

const load = async (path) => (await runnerImport(`./src/${path}.tsx`, { configFile: false })).module
const render = (component, props) => renderToStaticMarkup(createElement(component, props))

test('the opening editor connects its navigation, inspectors and playback controls', async () => {
  const { App } = await load('app/App')
  const html = render(App)
  for (const panel of ['rooms-panel', 'parameters-panel']) {
    assert.ok(html.includes(`id="${panel}"`))
    assert.ok(html.includes(`aria-controls="${panel}" aria-expanded="false"`))
  }
  for (const name of ['Drawing tools', 'Focus mode', 'Rewind', 'Step back', 'Step forward', 'Iteration']) {
    assert.ok(html.includes(`aria-label="${name}"`), name)
  }
  assert.match(html, /<summary>Wall finish<span>90° · At end<\/span>/)
  assert.match(html, /aria-label="Lock Living Room sites" aria-pressed="false"/)
  assert.match(html, /aria-label="Room areas".*aria-pressed="true"[^>]*>Current<.*>Target<.*>Difference</s)
  assert.match(html, /aria-label="Zoom in" aria-keyshortcuts="Plus ="/)
  assert.match(html, /aria-label="Zoom out" aria-keyshortcuts="-"/)
  assert.equal(html.match(/class="room-row"/g).length, html.match(/aria-label="Connect /g).length)
})

test('the plan menu shows a thumbnail, hint and room count for each example', async () => {
  const { ProjectMenu } = await load('app/ProjectActions')
  const html = render(ProjectMenu, { menu: 'project', studio: { plan: { name: 'Modern House' } } })
  const rows = [...html.matchAll(/<button class="example-plan( active)?">(.*?)<\/button>/gs)]
  assert.equal(rows.length, 11)
  for (const [, active, row] of rows) {
    assert.match(row, /<svg .*<path .*<\/svg>.*<small>[^<]+<\/small>.*<small>\d+ rooms<\/small>/s)
    assert.equal(Boolean(active), row.includes('Modern House'))
  }
  assert.match(rows[0][2], /Studio Flat.*2 rooms/s)
  assert.match(rows[7][2], /Duck.*9 rooms/s)
  assert.match(rows[8][2], /Crescent Library.*10 rooms/s)
  assert.match(rows[9][2], /Lotus Conservatory.*11 rooms/s)
  assert.match(rows.at(-1)[2], /Department Hall.*12 rooms/s)
})

test('room area comparisons show a signed difference and no misleading negative zero', async () => {
  const { roomArea } = await load('editor/rooms/Rooms')
  assert.equal(roomArea(12.14, 10, 'Current'), '12.1 m²')
  assert.equal(roomArea(12.14, 10, 'Target'), '10.0 m²')
  assert.equal(roomArea(12.14, 10, 'Difference'), '+2.1 m²')
  assert.equal(roomArea(10, 12.14, 'Difference'), '−2.1 m²')
  assert.equal(roomArea(9.96, 10, 'Difference'), '0.0 m²')
})

test('all workspaces keep the same tab order, icons and appearance control', async (t) => {
  const { App } = await load('app/App')
  const { Guide } = await load('guide/Guide')
  const original = globalThis.location
  t.after(() => {
    if (original === undefined) delete globalThis.location
    else globalThis.location = original
  })
  for (const [active, hash, component] of [
    ['Floor plan', '', App],
    ['Doors', '#doors', App],
    ['3D', '#3d', App],
    ['Experimental', '#experimental', App],
    ['Experimental', '#maze', App],
    ['Learn', '#sites', Guide],
  ]) {
    globalThis.location = { hash }
    const html = render(component)
    const header = html.match(/<header\b[^>]*>(.*?)<\/header>/s)[1]
    const nav = header.match(/<nav [^>]*aria-label="Workspace"[^>]*>(.*?)<\/nav>/s)[1]
    assert.equal(nav.match(/<svg /g).length, 5)
    const labels = nav.replaceAll(/<svg.*?<\/svg>/gs, '')
    assert.deepEqual(
      labels
        .replaceAll(/<[^>]+>/g, ' ')
        .trim()
        .split(/\s+/),
      ['Floor', 'plan', 'Doors', '3D', 'Experimental', 'Learn'],
    )
    assert.equal(labels.match(/aria-current="page"/g).length, 1)
    assert.equal(labels.match(/aria-current="page"[^>]*>([^<]+)/)[1].trim(), active)
    assert.match(header, /VoronoiFP.*aria-label="Workspace".*aria-label="Theme"/s)
    assert.equal(html.match(/href="#learn"/g)?.length ?? 0, active === 'Learn' ? 0 : 1)
  }
})

test('3D is a building workspace with orbit and walk controls, not a modal', async () => {
  const { default: BuildingView } = await load('house/HouseView')
  const plan = { ...rectangle('North wing', 12, 10, 2), buildingType: 'hospital' }
  const source = { plan, scene: evaluate(plan, defaults), title: 'Optimized' }
  const html = render(BuildingView, { source })
  assert.doesNotMatch(html, /<dialog|Full house|Close 3D/)
  assert.match(html, /<main class="building-view" aria-label="3D building"/)
  assert.match(html, /Hospital.*Optimized.*Orbit.*Walk.*Exterior.*Walls.*Cutaway/s)
  assert.match(html, /<option value="Flat" selected=""/)
  assert.match(html, /aria-label="Render style".*Daylight.*Golden hour.*Night.*Clay model.*Blueprint/s)
  assert.match(html, /aria-label="Ray tracing" aria-pressed="false"/)
  assert.match(html, /aria-label="Building lights".*aria-pressed="true"/s)
  assert.match(html, /title="Active 3D renderer"/)
  assert.match(html, /aria-label="Show surroundings" aria-pressed="true"/)
  assert.match(html, /class="house-sky" aria-hidden="true"/)
  assert.match(html, /aria-label="Export 3D model or render image"/)
  assert.match(html, /aria-label="Enter fullscreen"/)
  assert.doesNotMatch(html, /<footer/)
  assert.match(
    html,
    /<section class="house-stage"[^>]*>.*<canvas.*aria-label="Building layers".*<\/section>/s,
  )
})

test('only editor-backed tours offer the optimization timeline, speed and loop controls', async () => {
  const { default: BuildingView } = await load('house/HouseView')
  const plan = rectangle('Studio', 8, 6, 2)
  const source = { plan, scene: evaluate(plan, defaults) }
  const playback = { cursor: 7, end: 50, speed: 0.5, running: true, loop: true }
  assert.doesNotMatch(render(BuildingView, { source }), /3D optimization playback/)
  const html = render(BuildingView, { source, playback })
  assert.match(html, /aria-label="Orbit zoom"/)
  assert.match(
    html,
    /class="house-dock".*aria-label="Building layers".*aria-label="3D optimization playback"/s,
  )
  assert.match(html, /aria-label="Pause floor plan"/)
  assert.match(html, /aria-label="3D iteration"[^>]+max="50"[^>]+value="7"/)
  assert.match(html, /aria-label="Loop optimization" aria-pressed="true"/)
  assert.match(html, /aria-label="Optimization speed".*value="0.5" selected=""/s)
  const end = render(BuildingView, { source, playback: { ...playback, cursor: 50, running: false } })
  assert.match(end, /aria-label="Replay floor plan"/)
})

test('the 3D export dialog offers model and image output for the active layer', async () => {
  const { ExportDialog } = await load('house/ExportDialog')
  for (const site of [undefined, {}]) {
    const html = render(ExportDialog, {
      scene: { section: 'Cutaway', house: { site }, look: 'golden' },
      aspect: 1.5,
      capture: { current: null },
      close() {},
    })
    assert.match(html, /<dialog.*3D model.*Render image.*Cutaway.*Download GLB/s)
    assert.equal(html.includes('Include surroundings'), !!site)
  }
})

test('ray quality controls show preset and custom settings and lock during a render', async () => {
  const { RayQualityControls } = await load('house/RayQualityControls')
  const controls = (value, busy = false) => render(RayQualityControls, { value, busy, change: assert.fail })
  const standard = controls('standard')
  assert.match(
    standard,
    /Ray tracing quality.*value="standard" selected="".*Texture resolution.*value="2048" selected=""/s,
  )
  assert.match(standard, /Samples per pixel.*type="range"[^>]+min="1"[^>]+max="64"[^>]+value="4"/s)
  assert.doesNotMatch(standard, /checked=""|disabled=""/)
  const ultra = controls('ultra')
  assert.match(
    ultra,
    /value="ultra" selected="".*value="4096" selected="".*value="16".*checked="".*Soft contact shadows/s,
  )
  const custom = controls({ textureSize: 2048, samplesPerPixel: 23, contactShadows: true }, true)
  assert.match(custom, /value="custom" selected="".*value="2048" selected="".*value="23".*checked=""/s)
  assert.equal(custom.match(/disabled=""/g).length, 4)
})

test('exterior shows a footprint recommendation, shape overrides and pitch on raised roofs', async () => {
  const { default: BuildingView } = await load('house/HouseView')
  const plan = rectangle('Narrow', 18, 6, 3)
  const html = render(BuildingView, { source: { plan, scene: evaluate(plan, defaults) } })
  assert.match(
    html,
    /aria-label="Roof style".*value="Auto" selected="">Auto · Single slope.*Clay gable.*Slate gable.*Hipped.*Barrel vault.*Single slope.*Flat/s,
  )
  assert.match(html, /aria-label="Roof pitch".*Low.*value="Medium" selected="".*Steep/s)
})

test('the FPS badge can start minimized and the furniture selector reflects the current collection', async (t) => {
  const { RendererBadge } = await load('house/Viewport')
  const { FurnitureStyle } = await load('house/HouseView')
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  let stored = 'false'
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => (key === 'voronoifp.fps.minimized' ? stored : null) },
  })
  const badge = (fps) => render(RendererBadge, { backend: 'WebGL 2', fps })
  assert.match(badge(57), /WebGL 2.*57<\/strong> FPS.*aria-label="Minimize FPS" aria-expanded="true"/s)
  assert.match(badge(null), /Idle.*—<\/strong> FPS/s)
  stored = 'true'
  assert.match(badge(57), /aria-label="Show FPS" aria-expanded="false"/)
  assert.doesNotMatch(badge(57), /class="frame-rate"/)
  const selector = render(FurnitureStyle, { value: 'Loft', change: assert.fail })
  assert.match(
    selector,
    /aria-label="Furniture style".*Nordic.*Mid-century.*value="Loft" selected="".*Japandi/s,
  )
})

test('department stores show wide passages and expose a larger door width range', async () => {
  const { default: Doors } = await load('doors/Doors')
  const { Openings } = await load('shared/drawing/Openings')
  const plan = {
    ...rectangle('Store', 14, 8, 2),
    buildingType: 'departmentStore',
    xy: [3, 4, 11, 4],
    owner: [0, 1],
    links: [[0, 1]],
  }
  const scene = evaluate(plan, defaults)
  const drawing = render(Openings, { plan, scene, s: 0.02 })
  assert.equal(drawing.match(/data-opening="passage"/g)?.length, 2)
  const html = render(Doors, { plan, scene })
  const field = html.match(/<input[^>]*aria-label="Door width \(m\)"[^>]*>/)[0]
  assert.match(field, /max="4"/)
  assert.match(field, /value="2.4/)
})

test('Doors renders the current openings, routing controls and actionable errors', async () => {
  const { default: Doors } = await load('doors/Doors')
  const { Openings } = await load('shared/drawing/Openings')
  const doorLayout = { width: 0.8, entrance: { x: 8, y: 1 }, centers: [{ x: 4, y: 3 }] }
  const plan = { ...rectangle('Pair', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1], links: [[0, 1]], doorLayout }
  const scene = evaluate(plan, defaults)
  const drawing = render(Openings, { plan, scene, s: 0.02 })
  assert.match(drawing, /translate\(4 3\) rotate/)
  assert.match(drawing, /translate\(8 1\) rotate/)
  const html = render(Doors, { plan, scene })
  for (const label of [
    'Door placement preview',
    'Visualization maps',
    'Heatmap',
    'Gradient',
    'Detour',
    'Layers',
    'Zoom controls',
    'Fixed entrance',
    'Door width (m)',
    'MCMC',
    'Gradient descent',
    'Adam',
    'Optimize doors',
    'Sample points',
    'Random seed',
    'Fine-tune MCMC',
    'Temperature',
    'Cooling factor',
    'Initial step size',
    'Step decay',
    'First → last trial',
  ]) {
    assert.ok(html.includes(label), label)
  }
  assert.match(html, /value="0.80"/)
  assert.doesNotMatch(html, /role="alert"|NaN/)
  const blocked = render(Doors, { plan: { ...plan, doorLayout: undefined, links: [] }, scene })
  assert.match(blocked, /role="alert".*Back to floor plan/s)
  assert.match(blocked, /class="primary" disabled=""/)
})

test('door research controls label rejected trials, the final best, gradient settings and playback', async () => {
  const { History } = await load('doors/inspector/History')
  const { Tuning } = await load('doors/inspector/Tuning')
  const { defaults } = await import('../src/doors/parameters.ts')
  const { PlaybackControls } = await load('shared/ui/Playback')
  const options = { ...defaults, iterations: 2, method: 'gd' }
  const setup = render(Tuning, { options })
  assert.match(setup, /Fine-tune Gradient descent.*Learning rate.*Probe distance.*Step decay/s)
  assert.doesNotMatch(setup, /Temperature|Cooling factor/)
  const before = { metrics: { score: 1.5 } }
  const trials = [
    { step: 1, trial: 1.25, score: 1.25, accepted: true, learning_rate: 0.02 },
    { step: 2, trial: 1.6, score: 1.25, accepted: false, learning_rate: 0.0198 },
  ]
  const best = { metrics: { score: 1.25 } }
  const run = { index: 2, available: 3, total: 3, speed: 1, running: false }
  const history = (index) =>
    render(History, {
      before,
      trials,
      progress: { bestStep: 1 },
      run: { ...run, index },
      options,
      layout: { width: 0.87 },
      view: inspect(before, trials, best, index),
    })
  assert.match(history(0), /Original plan/)
  assert.match(history(1), /New best/)
  assert.match(history(2), /Rejected.*1\.60000.*1\.25000.*0\.0198/s)
  assert.match(history(3), /Best restored.*Best at step 1.*Trace CSV/s)
  const controls = render(PlaybackControls, {
    run: { ...run, index: 3 },
    label: 'Door optimization',
    endLabel: 'Best',
    live: true,
  })
  assert.match(controls, /Previous step.*Replay.*Next step.*Door optimization step.*Playback speed.*Live/s)
  assert.doesNotMatch(controls + history(0), /NaN|Infinity/)
})

test('FlowPortals overlays, trip histogram and side-by-side results use the recorded geometry', async () => {
  const { PlanDrawing } = await load('doors/preview/PlanDrawing')
  const { Baseline, Comparison } = await load('doors/inspector/Scores')
  const { Preview } = await load('doors/preview/Preview')
  const { MapLegend } = await load('doors/preview/MapLayer')
  const { computeField } = await import('../src/doors/fields.ts')
  const plan = { ...rectangle('Pair', 8, 4, 2), xy: [2, 2, 6, 2], owner: [0, 1], links: [[0, 1]] }
  const scene = evaluate(plan, defaults)
  const walls = [
    { a: [4, 0], b: [4, 4], rooms: [0, 1] },
    { a: [8, 0], b: [8, 4], rooms: [1], inward: [-1, 0] },
  ]
  const traffic = [
    [
      [1, 1],
      [4, 2],
    ],
    [
      [4, 2],
      [6, 3],
    ],
  ]
  const before = {
    plan: {
      walls: [
        [
          [0, 0],
          [8, 4],
        ],
      ],
      doors: [{ at: [4, 2], width: 0.87 }],
      entrance: [8, 1],
    },
    walls,
    rooms: [
      {
        id: 0,
        triangles: [
          [
            [0, 0],
            [8, 0],
            [8, 4],
          ],
          [
            [0, 0],
            [8, 4],
            [0, 4],
          ],
        ],
      },
    ],
    centers: [{ x: 4, y: 2 }],
    traffic,
    routes: traffic,
    metrics: { score: 1.5, walk: 3, access: 4 },
  }
  const best = { ...before, centers: [{ x: 4, y: 1 }], metrics: { score: 1.2, walk: 2.9, access: 3 } }
  const layers = { mesh: true, points: true, arrows: true, opacity: 77, labels: true, routes: true }
  const field = computeField(before, 'gradient')
  const drawing = createElement(PlanDrawing, {
    plan,
    scene,
    view: before,
    current: best,
    unit: 0.01,
    layers,
    field,
    peak: field.peak,
  })
  const html = renderToStaticMarkup(createElement('svg', null, drawing))
  assert.match(
    html,
    /data-field="gradient".*<canvas.*opacity:0.77.*data-mesh="true".*data-samples="true".*data-opening="swing"/s,
  )
  assert.equal(html.match(/data-samples="true"[^>]*>(.*?)<\/g>/s)[1].match(/<circle /g).length, 3)
  assert.doesNotMatch(html, /NaN|Infinity|undefined/)
  assert.match(render(MapLegend, { field, peak: 5, preview: false }), /Entry distance.*0 – 5.0 m/s)
  const baseline = render(Baseline, { before })
  assert.match(baseline, /Distribution of 2 walking trips/)
  assert.equal(baseline.match(/<rect /g).length, 17)
  const preview = render(Preview, {
    plan,
    scene,
    before,
    comparison: best,
  })
  assert.match(preview, /Original.*1.500.*Optimized.*1.200/s)
  assert.equal(preview.match(/class="door-drawing"/g).length, 2)
  const scores = render(Comparison, {
    before,
    best,
    options: { method: 'mcmc', samples: 3 },
    trials: [{ score: 1.2 }],
  })
  assert.match(scores, /20.00% lower.*Original.*Optimized.*Run settings/s)
})

test('iterative studies share a seekable plot with finite flat and missing values', async () => {
  const { IterationControls } = await load('experimental/studies/stage/IterationControls')
  const html = render(IterationControls, {
    label: 'Example',
    run: { index: 1, total: 2, available: 2, speed: 1, seek() {} },
    primary: { label: 'Loss', values: [0, 0, 0] },
    secondary: { label: 'Reference', values: [0, null, 0] },
  })
  assert.match(html, /Reference and Loss by step/)
  assert.match(html, /trace-seek.*Previous step.*Next step.*Example step.*Playback speed/s)
  assert.doesNotMatch(html, /NaN|Infinity|>Live</)
})

test('rewinding keeps the recorded loss trace and reports the inspected frame, not the last one', async () => {
  const { Loss } = await load('editor/parameters/Loss')
  const plot = (cursor, losses) =>
    render(Loss, { s: { doc: { cursor, frames: losses.map((loss) => ({ loss })) } } })
  const rewound = plot(1, [20, 15, 2])
  assert.match(rewound, /aria-valuetext="Iteration 1, loss 15.0000"/)
  assert.match(rewound, /max="2" value="1"/)
  assert.match(rewound, /25.0%/)
  assert.equal(rewound.match(/<polyline[^>]*>/)[0], plot(2, [20, 15, 2]).match(/<polyline[^>]*>/)[0])
  const initial = plot(0, [0])
  assert.match(initial, /Run Optimize/)
  assert.doesNotMatch(initial, /<input|NaN|Infinity/)
})
