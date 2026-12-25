# VoronoiFP architecture

The editor owns the project. Experimental reads a preview, works on temporary state, and can send a chosen **layout** back as a single undoable edit. Opening a study never changes the saved plan. The browser is the only runtime; the numerical code has no React dependency.

## Dependency boundaries

- [Solver](src/solver/) owns the numerical model, geometry and optimization. It imports only its own modules. [Layout](src/layout/) adds room edits, design rules, furnishings and circulation using that model. Neither layer depends on the UI or on a particular workspace.
- [Shared UI](src/shared/ui/) contains number fields, icons, overlays, the workspace switch and the connection graph. Shared code must not import the app shell or a feature. The app lazy-loads the 3D workspace. Doors and Experimental expose the current preview using a type-only dependency on its source contract.
- [App](src/app/App.tsx) composes features. [useWorkspace](src/app/useWorkspace.ts) coordinates navigation, selection, shortcuts and applying a preview. [useProjectCommands](src/app/useProjectCommands.ts) handles project menu actions, opening projects and exporting the visible snapshot. [main.tsx](src/main.tsx) mounts React and loads styles.

Import from the owning module for new work. The old [common controls](src/common.tsx), [randomization](src/randomize.ts), [preset seeding](src/presets/seeding.ts) and Experimental geometry and assessment entry points forward to the same implementations for existing clients and studies. [Architecture tests](tests/architecture.test.mjs) check import direction, including type imports and re-exports.

## Where to make a change

| Task                                   | Start here                                                                                                                                                                                                                                                           |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change menus or dialogs                | [ProjectActions](src/app/ProjectActions.tsx), [ProjectDialogs](src/app/ProjectDialogs.tsx), [Help](src/app/Help.tsx), [Randomize](src/app/Randomize.tsx)                                                                                                             |
| Change room targets, links or sites    | [Room operations](src/layout/rooms.ts), [site operations](src/layout/siteEdits.ts), [editor edits](src/editor/edits.ts), [room panel](src/editor/rooms/Rooms.tsx)                                                                                                    |
| Edit the footprint or canvas controls  | [Gestures](src/editor/canvas/interaction.ts), [input controller](src/editor/canvas/useCanvasInput.ts), [Canvas](src/editor/canvas/Canvas.tsx)                                                                                                                        |
| Change settings or the loss chart      | [Limits](src/solver/limits.ts), [Parameters](src/editor/parameters/Parameters.tsx), [WallFinish](src/editor/parameters/WallFinish.tsx), [Loss](src/editor/parameters/Loss.tsx)                                                                                       |
| Change the drawing                     | [Drawing](src/shared/drawing/Drawing.tsx), [Openings](src/shared/drawing/Openings.tsx), [labelPoint](src/shared/drawing/labelPoint.ts). [Wall paths](src/wallPaths.ts) are shared by the editor, thumbnails, studies and 3D floors.                                  |
| Add a preset                           | [Templates](src/presets/templates.ts) and [reference samples](src/presets/samples.ts) feed [builders](src/presets/builders.ts). Append to the [catalog](src/plans.ts) to keep preset indices stable.                                                                 |
| Change project validation or downloads | [Format](src/project/format.ts) validates data without the DOM. [Downloads](src/project/download.ts) handles browser export. [files.ts](src/files.ts) preserves both public imports.                                                                                 |
| Add an experimental study              | Follow the [two-file example](src/experimental/studies/README.md#add-a-study). A complete folder registers itself without a central menu entry.                                                                                                                      |
| Change visual styling                  | [Editor](src/style.css), [guide](src/guide/guide.css) and [new plan](src/newPlan/setup.css) order their styles with `@import`. [Experimental](src/experimental/experimental.css) and [study](src/experimental/studies/studies.css) styles load with their workspace. |

## Shared layout operations

Room indices link the room list, adjacency graph and site ownership. Removing a room must reindex all three. The wizard can use target fitting and graph edits before any sites exist. The [connection graph](src/shared/ui/ConnectionGraph.tsx) renders these inputs without owning a project.

Editor hit tests use screen-pixel tolerances and the first matching site. Experimental picks the nearest site. After selection, both use the same unlocked generators for room and wall movement. Inserting a site in the editor reapplies spacing to all sites; Experimental pins existing sites, including close pairs from an older project. The editor input controller keeps the plan and camera from pointer-down, previews intermediate edits and commits once on release.

[Briefs](src/layout/brief.ts) specify design rules. [Assessment](src/layout/checks.ts) evaluates a displayed scene, not a fresh partition. It uses [room and facade spans](src/layout/space.ts), [furniture placement](src/layout/furniture.ts), the [catalog](src/layout/catalog.ts) and [walkway checks](src/layout/walkways.ts). A door needs a single clear span; this is stricter than solver adjacency.

## Interactive paper guide

[Learn](src/app/Learn.tsx) watches `#learn` fragments and lazy-loads the [in-place guide](src/guide/EmbeddedGuide.tsx). A modal dialog keeps the rest of the document inert, and a shadow root isolates the lessons without loading a second page. Both guide entries reuse the [workspace switch](src/shared/ui/WorkspaceSwitch.tsx), studio header, theme and controls. [Guide styles](src/guide/guide.css) arrange the chapter list, drawing and inspector. The standalone Doors, 3D and Experimental buttons use the `#doors`, `#3d` and `#experimental` startup fragments. The [standalone entry](guide/index.html) still mounts the same [Guide](src/guide/Guide.tsx) for existing `/guide/` links. [Chapter IDs](src/guide/chapters.ts) are shared by both routes.

[Formula](src/guide/Formula.tsx) renders numbered native MathML from the [equation definitions](src/guide/equations/). [Examples](src/guide/examples.ts) supplies teaching plans. The [method comparison](src/guide/comparison.ts) uses explicit polygons and a fresh Voronoi partition of the same footprint. [Loss analysis](src/guide/lossAnalysis.ts) derives diagrams from the [actual solver terms](src/guide/solver.ts).

The [optimization chapter](src/guide/Optimization.tsx) separates the [figure](src/guide/OptimizationFigure.tsx) and [timeline](src/guide/Timeline.tsx) from [playback](src/guide/usePlayback.ts), which runs the chosen weights in a dedicated [worker](src/guide/worker.ts). Neither guide entry passes the editor project into a lesson. [Paper references](src/shared/paper.ts) are shared with editor help.

## New plans and project files

[New plan](src/newPlan/NewPlan.tsx) owns an isolated three-step draft. [Boundary import](src/newPlan/boundary.ts) dispatches to [coordinate and SVG parsers](src/newPlan/formats/) before converting units and [normalizing the outline](src/newPlan/outline.ts). The [sketch model](src/newPlan/sketch.ts) handles corner edits and local undo independently of the editor.

[Building programs](src/presets/buildings.ts) define each building type’s suggested size, seed, rooms, weights and links. [Room setup](src/newPlan/program.ts) fits targets and prepares graph-aware placement. The optional `buildingType` field survives edits, saved projects and exports. Older projects default to a house. [useStartPreview](src/newPlan/useStartPreview.ts) owns the cancellable [worker](src/newPlan/worker.ts). A result is usable only for its original request and must pass the same `validPlan` check as imported projects. Creating the plan makes one undoable edit; starting optimization reuses normal editor playback.

[Saved plans](src/app/SavedPlans.tsx) uses [named snapshots](src/project/library.ts) in separate local storage keys, independent of autosave. [Data exports](src/project/export.ts) produce project, boundary and room-area files. [Downloads](src/project/download.ts) also handles the SVG clone and PNG encoding.

## Editor state and workers

[useStudio.ts](src/useStudio.ts) composes draft state, the displayed scene and the edit API. [currentFrame](src/editor/state/project.ts) reconstructs the displayed plan for both the studio and autosave. A `null` finish records a failed fit; `undefined` means no fit was attempted. The [state modules](src/editor/state/) separate project construction and finish changes, undo/redo, timeline transitions, browser persistence and playback.

- Edits start from what the user sees. [History](src/editor/state/history.ts) keeps complete documents, including their recorded frames. A new edit clears redo. Changing only wall finishing reuses the raw solver timeline.
- [Timeline](src/editor/state/timeline.ts) pairs each frame's `xy` with `owner`. Optimizer moments belong to the **last recorded frame**, not necessarily the displayed frame. [Playback](src/editor/state/usePlayback.ts) replays history before requesting new batches from the [solver worker](src/solver/worker.ts).
- [Autosave](src/editor/state/useAutosave.ts) saves the visible plan and settings, not the undo stack or experimental state. Both JSON import and autosave restoration use the same validator.
- Randomization, alternative search and evolution are replaceable jobs. [useWorkerTask](src/shared/useWorkerTask.ts) binds a [worker task](src/shared/workerTask.ts) to component lifetime. Use a stable factory with `new Worker(new URL(..., import.meta.url))`. Return `continue` for progress and `done` for the final reply. Cancellation and replacement discard stale messages. Streaming playback remains separate because it resumes checkpoints and issues many batches.

## Geometry and optimization

[Model](src/solver/model.ts) defines plans, settings, defaults and frames. [Limits](src/solver/limits.ts) defines shared input bounds and core settings validation. [Metrics](src/solver/metrics.ts) defines the shared-wall threshold and normalized absolute area error; the latter is not the squared loss used by Adam.

[Seeding](src/solver/seeding.ts) generates sites and [randomization](src/solver/randomize.ts) arranges them using the room graph. [Geometry](src/solver/geometry.ts) clips cells. [Objective](src/solver/objective.ts) evaluates costs and gradients, using [derivatives](src/solver/derivatives.ts) for vertex and edge contributions. [Sites](src/solver/sites.ts) handles projection, spacing and locks.

[Optimization](src/solver/optimize.ts) remains the public solver entry point. `optimizer` advances constrained Adam and optionally merges sites. `recordTrajectory` includes frame zero and the final checkpoint. The opening example records only a prefix of the normal schedule; the guide and each Experimental refinement record their own full schedules. The editor worker streams batches rather than recording a second timeline.

[straighten.ts](src/solver/straighten.ts) chooses a wall style and fallback order. [Finishing](src/solver/finishing/) separates graph tracing, orthogonal routing, a [search over wall directions](src/solver/finishing/search.ts) for Nearest wall and Mixed, area fitting, assembly, validation and selection. A shared wall has one geometry referenced by both faces. Finishing must preserve the outer boundary, satisfied links and area tolerances. Keep changes to finish styles independent of the loss computation.

## Door optimization

[Doors](src/doors/Doors.tsx) composes the [preview](src/doors/preview/Preview.tsx) and the [inspector](src/doors/inspector/Inspector.tsx). The [session](src/doors/useDoorSession.ts) coordinates inputs, keyboard shortcuts, playback and the validated result. The inspector and [run summary](src/doors/inspector/Scores.tsx) share [parameter definitions](src/doors/parameters.ts). The pinned [FlowPortals engine](src/doors/flowportals/) and matching [CDT WebAssembly](public/flowportals/) remain separate from these modules.

- **Computation.** The [adapter](src/doors/adapter.ts) passes footprint edges, displayed partitions, requested openings and a fixed entrance to a [worker](src/doors/worker.ts). Department stores share a [door initializer](src/layout/doorSeed.ts) across the editor, Doors and 3D. When an oversized curved store would exceed the triangulator's limit, [curve routing](src/doors/curveRouting.ts) coarsens just the bends within a bounded deviation and treats each chord as two solid sides, not an opening candidate. The original drawing and straight spans are unchanged. [Search](src/doors/search.ts) uses the same trips for every proposal, batching messages without thinning the trace. [useDoorSearch](src/doors/useDoorSearch.ts) controls worker lifetime and resampling. [Search state](src/doors/searchState.ts) handles progress, cancellation, failure and completion without depending on React.
- **Inspection.** [Playback](src/shared/ui/Playback.tsx) can pause while computation continues. [Trace inspection and CSV](src/doors/trace.ts) distinguish step zero, the exact proposals and the restored best. Only the validated final best can be applied, never the placement under the cursor. Changing trip inputs recomputes the baseline; changing the step schedule does not.
- **Maps.** The [grid](src/doors/grid.ts) and [fields](src/doors/fields.ts) adapt [FlowPortals Studio](https://github.com/WvXY/FlowPortals/tree/df9946ca90ade033d5f054fc1aa5826c526482fc/studio) outside the engine sync list. Cache the 128-cell grid by wall identity and reopen only the active door crossings. Traffic diffuses along open cardinal links. Gradient uses eight-neighbor paths, and detour subtracts the open-grid distance. These estimates never enter the solver.
- **Drawing.** [Map selection and colors](src/doors/maps.ts) use preview routes during playback and all trips for endpoint comparisons. Both plans share one color maximum and [camera](src/doors/preview/usePlanCamera.ts), even if a sheet is enlarged. [PlanDrawing](src/doors/preview/PlanDrawing.tsx) places the reusable [canvas and arrows](src/doors/preview/MapLayer.tsx) below the walls and [opening symbols](src/doors/preview/Opening.tsx).

[Session tests](tests/door-session.test.mjs), [map tests](tests/door-maps.test.mjs) and [integration tests](tests/doors.test.mjs) cover transitions, export compatibility, map calibration and application to editor frames.

[TracePlot](src/shared/ui/TracePlot.tsx) and the playback controls are shared with [iterative studies](src/experimental/studies/stage/IterationControls.tsx). Pass comparable quantities on the same axis, with `null` gaps for missing data. See the [study author guide](src/experimental/studies/README.md#show-optimization-progress).

On Apply, [project state](src/editor/state/project.ts) keeps `doorLayout` on the current frame, not the solver base plan or checkpoint. `currentFrame` includes the layout in the visible plan, so existing autosave and project exports capture it. [Openings](src/layout/openings.ts) matches each center to its link's actual straight span and checks the entrance against the facade before drawing or building the house. The 3D model offsets the gaps, collision runs and furniture landings together. Experimental previews retain their independent design brief.

## Interactive 3D workspace

[useWorkspace](src/app/useWorkspace.ts) freezes a snapshot when the user enters the [3D tab](src/house/HouseView.tsx). The editor uses Activity to suspend shortcuts and keep its viewport. Doors and Experimental stay mounted but hidden to preserve worker results. Their capture handles provide the inspected door placement or selected layout and furniture without applying an edit. [Building styles](src/house/styles.ts) control wall heights, glazing, palette, flooring and the initial roof. The [house model](src/house/model.ts) uses the displayed scene and shared layout assessment, not a second solver. It splits walls at passing door spans for both the [mesh](src/house/building.ts) and walk collisions. Coordinates remain in plan metres; height is the third axis. The [floor texture](src/house/floor.ts) reuses the drawing’s even-odd room paths. The [renderer](src/house/render.ts) uploads the mesh and texture when the model changes. [WebGPU](src/house/webgpu.ts) renders a cached directional shadow map and separate multisampled opaque and glass passes. The [WGSL shader](src/house/shader.ts) uses 0–1 clip depth. [WebGL 2](src/house/webgl.ts) uses the same packed [edge attributes](src/house/upload.ts) and [lighting uniforms](src/house/lighting.ts) but −1–1 clip depth. WebGL 2 also caches a depth-only sun pass. The [CPU renderer](src/house/software.ts) samples surface UVs in perspective, rejects transparent leaf texels before depth writes and approximates styles with a final color and depth pass. [Materials](src/house/materials.ts) load a local 4×4 atlas with 8 px gutters once per viewer module. Each renderer reuses the atlas while the plan-specific floor changes. [Surroundings](src/house/site.ts) follow the exterior walls and entrance, with separate pedestrian obstacles that never enter the room assessment or saved project. The [roof profile](src/house/roof.ts) aligns a single ridge to the footprint and splits the roof, soffits and gable walls at the same folds.

[useHouseView](src/house/useHouseView.ts) keeps roof style, camera state and furniture variants local to the tab. [useWalk](src/house/useWalk.ts) manages visitor motion. [useViewport](src/house/useViewport.ts) owns gestures, canvas resizing and renderer cleanup. All three rendering paths share the [camera basis](src/house/camera.ts) and [mesh layout](src/house/mesh.ts). The canvas is keyed by backend: device loss or failed initialization replaces only the canvas, never the tour. Abort pending initialization on exit. Camera and render-style changes redraw without re-uploading geometry or the floor texture. The [FPS meter](src/house/frameRate.ts) samples successful draws rather than running its own frame loop. [Furniture collections](src/house/interiors.ts) drive the [piece meshes](src/house/furnish.ts) and rugs. Changing collections refreshes geometry and the floor atlas, not the fit or camera.

## Experimental workspaces

[Experimental.tsx](src/experimental/Experimental.tsx) assembles the [layout controls](src/experimental/layouts/) and study host. The search hook owns the cancellable job; the view hook derives the current, candidate and before-moves previews. [View](src/experimental/view.ts) is the shared contract. [Assessment](src/layout/checks.ts) scores the displayed geometry with the same checks used in search.

[Draft history](src/experimental/layouts/draft.ts) keeps edits separate from the editor and from generated alternatives. [Manipulation](src/experimental/layouts/manipulation.ts) constrains geometry and validates manual placements, retaining the same scene as the report so shared-door identity survives undo. [Search](src/experimental/search.ts) ranks layouts using local [options](src/experimental/search/options.ts) and seeded [proposals](src/experimental/search/proposals.ts). It records the starting sites, every initial Adam step and each accepted proposal plus refinement steps for [replay](src/experimental/layouts/Replay.tsx). Solver loss and finished-layout ranking costs are independent.

[Studies](src/experimental/studies/Studies.tsx) handles workspace selection, not feature logic. The [study slot](src/experimental/studies/host/StudySlot.tsx) isolates errors and uses React Activity for visited panels to keep local controls without running hidden effects. A study can offer a compatible plan through `editLayout`; it goes into the temporary draft, not directly into the editor. Each study declares its group, order and writable layers locally. The [registry](src/experimental/studies/registry.ts) loads metadata eagerly and the active panel lazily. The [host state](src/experimental/studies/host/state.ts) scopes shared geometry and pinned results to their source preview. Keep study-specific controls and model code in the study's folder; never import a sibling study.

### Multi-floor stair experiment

[Multi-floor stairs](src/experimental/studies/floors/index.tsx) keeps its stack in the study session. [The model](src/experimental/studies/floors/model.ts) uses one world-space stair footprint and one shared inner ring for all upper slabs. Each preview retains its own partitions, room ownership and furnishings. Checks reject obstructed openings, reserve the solid landing and re-route the stair room around the void. The [drawing](src/experimental/studies/floors/Drawing.tsx) compares adjacent levels, with an exploded slab diagram and a section. No floor stack enters the single-storey project format or walkthrough.

### Differentiable power diagrams

The [power study controller](src/experimental/studies/power/usePowerStudy.ts) owns weights, grouping, targets and replay, separate from [weight controls](src/experimental/studies/power/WeightControls.tsx) and [results](src/experimental/studies/power/Results.tsx). The shared solver accepts optional per-site weights for clipping and objective derivatives. `evaluate` still builds an ordinary Voronoi diagram; `scorePartition` scores either partition. The weighted Lloyd integral includes the moving-edge contribution, even across two sites of the same room. The connectivity penalty differentiates the current attraction pairs, not changes in adjacency.

[Joint Adam](src/experimental/studies/power/optimize.ts) uses the position and weight derivatives directly. In constrained mode, [Newton balancing](src/experimental/studies/power/balance.ts) first solves `A(x,w) = target`. The [implicit gradient](src/experimental/studies/power/gradient.ts) solves `A_wᵀ λ = E_w` and returns `E_x − A_xᵀ λ` without differentiating the Newton iterations. Both solves use the same symmetric area Jacobian. Each shared edge contributes its length divided by twice the distance between generators to a graph Laplacian. Adding a constant to all weights changes nothing, so the solve fixes one weight and recenters the result.

The [study worker](src/experimental/studies/power/optimize.worker.ts) pairs each weighted frame with an ordinary Adam frame. Site ownership stays fixed and neither trajectory goes through wall finishing. No editor state or saved frame carries experimental weights.

## Verification

Run `npm test` and `npm run build`. For smaller checks:

```sh
node --experimental-strip-types --test tests/architecture.test.mjs tests/model-contracts.test.mjs tests/canvas-interaction.test.mjs
node --experimental-strip-types --test tests/studies.test.mjs
node --experimental-strip-types --test tests/edits.test.mjs tests/studio.test.mjs tests/workerTask.test.mjs
node --experimental-strip-types --test tests/optimizer.test.mjs tests/straighten.test.mjs
```

The study test loader discovers each installed folder's tests. Test new shared state with a synthetic study as well as with a real panel, so feature removal remains supported.
