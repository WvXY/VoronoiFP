# VoronoiFP

VoronoiFP is a browser-based floor plan editor. Drag rooms and walls, set target areas and connections, then replay the optimization to see how the layout changes. The TypeScript solver runs locally, without a backend or API keys.

**[Project page](https://cgenglab.github.io/en/publication/pg24_floorplan/)** · **[Paper (Eurographics)](https://doi.org/10.2312/pg.20241296)** · [Paper PDF](https://www.dropbox.com/scl/fi/culi7j1v14r9ax98rfmd6/2024_pg24_floorplan.pdf?rlkey=s5xwncuybrtsj5vyphhn61u0h&dl=0) · [Original Rust implementation](https://github.com/nobuyuki83/floor_plan)

## Run and test

Use Node 22.16+ or Node 24 and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

`npm test` checks numerical gradients, clipping, convergence, adjacency, random starts, pinned rooms, deterministic checkpoint/replay, project validation, and browser autosave. `npm run build` type-checks the app and emits the static site and its worker into `dist/`.

## Cloudflare Pages

For a Git-connected **Pages** project, use the repository root, framework preset **None**, build command `npm run build`, and output directory `dist`. The Node version is pinned in `.node-version`. Alternatively, build locally and use Pages Direct Upload with the contents of `dist/`. Deploy the entire build, including `assets/`, which contains the optimizer worker. The included `_headers` enables immutable caching for content-hashed assets, not the HTML document. Serve over HTTP(S), not `file://`.

## Working with plans

- **Modern House** opens at iteration 64 of a real 250-step run. Drag the timeline back to see its starting state, or choose **Randomize** for a new deterministic seed and site count. The plan menu also contains **New plan**, example presets (**Shape A**, **Shape B**, **Shape C**, **Duck**, **City Apartment**, **L-Shaped Villa**, **Courtyard House**, **Townhouse**, **Design Studio**, **Pavilion House**, **Octagon House**, **Curved Pavilion**), rename and reopen actions.
- Click a room to change its name, icon, color, target area or site lock. The room list shows **current** area. Editing a target redistributes the remaining area proportionally. Changing the outline keeps the target ratios.
- **V** selects. Drag a room to translate its sites, or a partition to move the adjacent pair of sites. **H** pans. Scroll to zoom and press **0** to fit. **B** edits the outline: drag corners, click edges to split, double-click a corner to remove. Hold Alt to bypass the 0.1 m snap. **S** exposes Voronoi sites: click a room to add a site, drag a dot to move it and double-click to remove it. Each room retains at least one site.
- Select two nodes in **Connections** to toggle a requested shared wall. A dashed edge means that pair is not currently adjacent. A lock fixes site coordinates during optimization, not the entire room boundary. Doors and windows are illustrative overlays, not constraints.
- **Space** starts/pauses, arrow keys step, and the timeline and loss plot replay previous iterations. Edits start a new timeline from the visible layout. Undo/redo restores earlier edits and their histories. Use the layer menu to inspect cells and toggle annotations.
- **Merge nearby sites** is off by default. Enable it in **Parameters**, choose a **Merge distance** (default 0.75 m), and start optimization. Press **S** to see the cells; the panel reports how many sites remain and how many merged. To compare runs from the same starting layout, rewind to iteration 0 before toggling. Changing the switch or distance starts a new timeline from the visible frame, just like the loss weights.
- **Straight walls** defaults to **At end**. On the final iteration, neighboring rooms share fitted horizontal or vertical walls wherever possible. Choose **On pause** to preview the fit at any iteration or **Off** to see the raw Voronoi walls. The optional cells and site overlays show the underlying generators.
- **Export → Editable project** saves the current layout and settings as JSON; open it from the plan menu. SVG and PNG export the drawing. The latest plan is also saved in this browser and reopens after a reload or a closed tab; if several tabs are edited, the last change wins. If the browser can't store it, the editor asks before you leave. Missing, corrupt or outdated saved data opens **Modern House** instead. Neither project files nor the browser copy include the animation or undo stack.

## Solver and limitations

The footprint is one simple polygon in metres (no holes). The implementation supports 2–12 rooms, up to 128 polygon vertices, 128 sites and 2,000 steps. Half-plane clipping produces exact polygonal cells. Signed moments give area, centroids and the integrated squared site distance. Supporting bisectors give analytic derivatives for moving walls, including intersections with the outer boundary. Opposing edges across a concavity are cancelled before measuring adjacency. Full coverage is enforced by construction; locked positions are fixed rather than penalized.

The four weights control proportional room-area error, smoothed Manhattan wall length, disconnected-component/missing-link attraction and Lloyd regularization. Adam updates the site positions with a tenfold learning-rate reduction after 60% of the iteration budget. This is a browser adaptation, not a byte-for-byte port of the Rust/Candle optimizer. The examples retain the original outlines, ratios, requested connections and anchored entry concept, with rescaled coordinates, different initialization, normalized weights and a smaller site budget. The objective is nonconvex and can jump as the topology changes; arbitrary constraints may not all be achievable. These are schematic layouts, not construction or code-compliance drawings.

**Randomize** draws new sites, places one core cell per room so that linked rooms are close, and grows the rooms over neighboring cells. It then runs the solver on that start with the current settings, in a Web Worker, and draws again if a requested connection is missing or a room is split. The same seed, site count, plan and settings always give the same start. If no attempt satisfies everything (at most 12, fewer above 500 steps), the closest start is used and a message says so. Changing the settings afterwards can still change the outcome.

Optional site merging runs before the first update and every five iterations through the first 90% of a run. Each pass replaces disjoint pairs of nearby Voronoi neighbors in the same unlocked room with their midpoint, closest first. It skips obstructed pairs and rejects a batch if it splits a room or removes a satisfied link. The last 10% lets the remaining sites settle. This reduces redundant generators during optimization; it is independent of the final **Straight walls** pass.

The last step traces each shared partition from junction to junction, aligns wall runs and adjusts their positions to preserve the optimized room areas. It keeps the outer boundary unchanged and rejects fits that cross, lose satisfied links, or change an individual room area by more than 1.5%. When a right-angle layout is infeasible, it tries simpler straight segments at other angles before falling back to the original walls. The fitted geometry drives room measurements, hit testing, and image exports. The loss chart describes the underlying optimization, before wall fitting. JSON stores the generators and finishing mode so the layout can be rebuilt on load.

Interactive runs use a Web Worker with one outstanding batch. The UI retains coordinates, site ownership, and a scalar loss per step, plus Adam moments at the most advanced step. The short Modern House history is computed at startup. The number of optimization steps displayed per second is intentionally paced independently of solver throughput.

## Reference

Xuanyu Wu, Kenji Tojo, and Nobuyuki Umetani. “[Free-form Floor Plan Design using Differentiable Voronoi Diagram](https://doi.org/10.2312/pg.20241296).” *Pacific Graphics 2024*. The Eurographics Association. DOI: `10.2312/pg.20241296`.

The [upstream MIT notice](public/LICENSE.txt) and [dependency notices](public/THIRD-PARTY-NOTICES.txt) are shipped with the site.
