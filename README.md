# VoronoiFP

VoronoiFP is a browser-based floor plan editor. Drag rooms and walls, set target areas and connections, then replay the optimization to see how the layout changes. The TypeScript solver runs locally, without a backend or API keys.

**[Open the app](https://wxy.one/)** · **[Project page](https://cgenglab.github.io/en/publication/pg24_floorplan/)** · **[Paper (Eurographics)](https://doi.org/10.2312/pg.20241296)** · [Paper PDF](https://www.dropbox.com/scl/fi/culi7j1v14r9ax98rfmd6/2024_pg24_floorplan.pdf?rlkey=s5xwncuybrtsj5vyphhn61u0h&dl=0) · [Original Rust implementation](https://github.com/nobuyuki83/floor_plan)

[Tutorials](docs/tutorials.md) · [Settings reference](docs/settings.md) · [All guides](#documentation) · [Run locally](#run-and-test) · [Architecture](ARCHITECTURE.md)

![The Modern House example after 250 iterations, with room areas, the connection graph, solver weights and the loss curve](docs/images/floor-plan.webp)

## What you can do

- **Generate a floor plan.** Set the outline, rooms, target areas and connections. The solver moves Voronoi sites to match them, and you can replay every iteration.
- **Edit it directly.** Drag rooms, walls, corners and sites, then continue optimizing from the layout you see.
- **Finish the walls.** Choose 90°, nearest wall, mixed, angled or curved partitions without changing the sites.
- **Place the doors.** Search for openings with a better walking and entrance score using FlowPortals, then compare them on heatmaps.
- **See the building in 3D.** Orbit a furnished model, walk through it, or export a GLB file or PNG render.
- **Test design ideas.** Generate alternative layouts and explore 13 optional studies, from sightlines to multi-floor stairs.
- **Learn the method.** Work through seven interactive chapters based on the paper.

| Exterior                                                                                               | Cutaway                                                                                           |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| ![Modern House in 3D with a clay gable roof and landscaped surroundings](docs/images/3d-exterior.webp) | ![The same house with its walls lowered to show the furnished rooms](docs/images/3d-cutaway.webp) |

These are schematic layouts, not construction or code-compliance drawings. See [Solver and limitations](docs/method.md#solver-and-limitations).

## Quick start

1. [Open the app](https://wxy.one/), or [run it locally](#run-and-test). A first visit opens **Modern House** at iteration 64. If you have an autosave, choose the example from the plan name menu to follow along.
2. Press **Space** to run the remaining iterations. Drag the timeline to look back at earlier steps.
3. Drag a wall, or click a room and change its target area. Press **Space** again to optimize from there.
4. Open **Doors** to improve the openings, or **3D** to look around the result.
5. Choose the plan name → **New plan** to use your own boundary and rooms.

## Documentation

**First time here?** [Optimize a two-room flat, place its door and import a custom boundary](docs/tutorials.md). The tutorials include expected areas and recovery steps.

| I want to…                             | Guide                                                                                                                                                                                          |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Draw or import an outline              | [New plan](docs/editor.md#start-from-a-new-boundary) · [File formats](docs/editor.md#drawing-and-file-formats) · [Examples](docs/editor.md#example-plans)                                      |
| Edit, replay and save a layout         | [Floor plan](docs/editor.md#edit-and-replay) · [Shortcuts](docs/editor.md#keyboard-shortcuts) · [Save and export](docs/editor.md#save-and-export)                                              |
| Tune a run or restore defaults         | [Preferences](docs/settings.md#browser-preferences) · [Solver ranges](docs/settings.md#floor-plan-parameters) · [Project JSON](docs/settings.md#editable-project-json)                         |
| Place doors and inspect walking routes | [FlowPortals](docs/doors-and-3d.md#optimize-doors-with-flowportals) · [Walking maps](docs/doors-and-3d.md#visualize-walking-patterns)                                                          |
| Walk through a building or export it   | [3D, GLB and PNG](docs/doors-and-3d.md#explore-in-3d) · [Ray tracing](docs/settings.md#ray-traced-images)                                                                                      |
| Try a study or compare designs         | [Floor plan switches](docs/experiments.md#try-experiments-in-floor-plan) · [Layouts and studies](docs/experiments.md) · [Living Maze](docs/experiments.md#living-maze) · [Roadmap](ROADMAP.md) |
| Understand the algorithm               | [Interactive chapters](https://wxy.one/#learn) · [Method and limits](docs/method.md) · [References](#reference)                                                                                |
| Contribute or deploy                   | [Development](docs/development.md) · [Architecture](ARCHITECTURE.md) · [Add a study](src/experimental/studies/README.md) · [Cloudflare Pages](#cloudflare-pages)                               |

**Keep a backup.** Autosave and named copies live in the current browser. Use **Export → Editable project** to move a plan to another browser or keep a copy before clearing site data. A drawing, boundary or 3D file cannot restore the editable project.

## Run and test

Use npm with [Node 22.16.0](.node-version) (the CI version), a later 22.x release or Node 24+. No environment file is required.

```sh
git clone https://github.com/WvXY/VoronoiFP.git
cd VoronoiFP
npm ci
npm run dev
```

Open the address that Vite prints. The editor lives at `/` and the standalone interactive guide at `/guide/`.

| Command                                      | Purpose                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`                                | Start the development server                                             |
| `npm run check`                              | Run the same formatting, tests and production build as CI                |
| `npm run typecheck`                          | Type-check the application and Vite configuration without writing output |
| `npm run format:check`                       | Report formatting problems; `npm run format` fixes them                  |
| `npm test`                                   | Run the tests                                                            |
| `npm run bench`                              | Time the Modern House replay and CPU stages of the 3D view in Node       |
| `npm run build`                              | Type-check and build into `dist/`                                        |
| `npm run preview`                            | Serve the finished build locally                                         |
| `npm run sync:flowportals -- ../FlowPortals` | [Update the FlowPortals engine](src/doors/flowportals/README.md)         |

`npm test` checks solver geometry, deterministic replay, project editing and storage, worker lifecycles, and experimental module behavior. `npm run build` type-checks the app and emits the static site, workers and lazy-loaded studies into `dist/`.

## Project structure

| Path                                                         | Contents                                                                |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| [`src/app/`](src/app/), [`src/shared/`](src/shared/)         | Workspace shell, navigation, browser preferences and reusable controls  |
| [`src/solver/`](src/solver/)                                 | Voronoi geometry, objective, Adam optimizer and wall finishing          |
| [`src/layout/`](src/layout/)                                 | Room edits, design rules, furniture and walkways                        |
| [`src/editor/`](src/editor/), [`src/newPlan/`](src/newPlan/) | Floor plan workspace and new plan dialog                                |
| [`src/doors/`](src/doors/)                                   | Door optimization and walking maps                                      |
| [`src/house/`](src/house/)                                   | 3D viewer, renderers and exports                                        |
| [`src/experimental/`](src/experimental/)                     | Layout search and optional studies                                      |
| [`src/guide/`](src/guide/)                                   | Interactive paper guide                                                 |
| [`src/project/`](src/project/)                               | Project format, named copies and exports                                |
| [`tests/`](tests/)                                           | Tests run by `npm test`; some modules also keep tests beside their code |

[ARCHITECTURE.md](ARCHITECTURE.md) explains how these fit together and where to make a change.

## Cloudflare Pages

For a Git-connected **Pages** project, use the repository root, framework preset **None**, build command `npm run build`, and output directory `dist`. The Node version is pinned in `.node-version`. Alternatively, build locally and use Pages Direct Upload with the contents of `dist/`. Deploy the entire build, including `assets/`, which contains the optimizer worker. The included `_headers` revalidates both HTML entries and `startup.js`, while allowing immutable caching for hashed assets. Keep `404.html` at the top level so Pages returns a real 404 instead of the editor HTML for missing scripts. On a failed entry download the browser requests fresh HTML once; an open editor prompts before reloading if a lazy workspace is unavailable. Serve over HTTP(S), not `file://`.

## Reference

Xuanyu Wu, Kenji Tojo, and Nobuyuki Umetani. “[Free-form Floor Plan Design using Differentiable Voronoi Diagram](https://doi.org/10.2312/pg.20241296).” _Pacific Graphics 2024_. The Eurographics Association. DOI: `10.2312/pg.20241296`.

[CITATION.cff](CITATION.cff) has the same citation in a machine-readable form. The [reading list](docs/method.md#reading-list) connects the references to the implementation.

### Furniture placement

The [furniture fitter](src/layout/furniture.ts) uses beam search followed by a short [simulated annealing pass](src/layout/refineFurniture.ts). It adapts ideas from two SIGGRAPH 2011 papers rather than reproducing either system:

- Yu et al., [Make it Home: Automatic Optimization of Furniture Arrangement](https://doi.org/10.1145/1964921.1964981) — stochastic moves and cooling to explore alternatives beyond the initial layout.
- Merrell et al., [Interactive Furniture Layout Using Interior Design Guidelines](https://doi.org/10.1145/1964921.1964982) — scoring furniture relationships, clearances and circulation.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) to report a bug or change the code, and [SECURITY.md](SECURITY.md) to report a vulnerability privately.

## License

VoronoiFP is available under the [MIT License](LICENSE). Some parts have their own terms:

- The original Rust implementation is by Nobuyuki Umetani, under the [MIT License](public/LICENSE.txt).
- The triangulator in `public/flowportals/cdt.wasm` is built from CDT, under the [Mozilla Public License 2.0](public/flowportals/CDT-LICENSE.txt). Its [notice](public/flowportals/CDT-NOTICE.txt) links to the source.
- React, Lucide and the Geist font keep the licenses in the [dependency notices](public/THIRD-PARTY-NOTICES.txt).

These notices are shipped with the site.
