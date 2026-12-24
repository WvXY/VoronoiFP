# VoronoiFP architecture

The editor owns the project. Experimental reads a preview, works on temporary state, and can send a chosen **layout** back as a single undoable edit. Opening a study never changes the saved plan. The browser is the only runtime; the numerical code has no React dependency.

## Where to make a change

| Task                                          | Start here                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Change workspace navigation, menus or dialogs | [app/App.tsx](src/app/App.tsx) coordinates the two workspaces. [Navigation](src/app/Navigation.tsx), [ProjectActions](src/app/ProjectActions.tsx), [ProjectDialogs](src/app/ProjectDialogs.tsx), [Help](src/app/Help.tsx) and [Randomize](src/app/Randomize.tsx) own their respective UI. [main.tsx](src/main.tsx) only mounts React and loads styles. |
| Edit a room or footprint                      | [editor/edits.ts](src/editor/edits.ts) returns a new plan. [Rooms](src/editor/rooms/Rooms.tsx) and [Canvas](src/editor/canvas/Canvas.tsx) own interaction. The camera, toolbar and playback controls are separate from pointer edits.                                                                                                                  |
| Change settings or the loss chart             | [Parameters](src/editor/parameters/Parameters.tsx), [WallFinish](src/editor/parameters/WallFinish.tsx), [Loss](src/editor/parameters/Loss.tsx).                                                                                                                                                                                                        |
| Change the drawing                            | [Drawing](src/shared/drawing/Drawing.tsx), [Openings](src/shared/drawing/Openings.tsx), [labelPoint](src/shared/drawing/labelPoint.ts). [wallPaths.ts](src/wallPaths.ts) builds the same room and curve paths for editor, thumbnails and studies.                                                                                                      |
| Add a preset                                  | [templates.ts](src/presets/templates.ts) holds architectural templates; [samples.ts](src/presets/samples.ts) holds reference shapes. [builders.ts](src/presets/builders.ts) constructs plans and [plans.ts](src/plans.ts) exposes the catalog. Append rather than reorder entries to keep preset indices stable.                                       |
| Change project validation or downloads        | [project/format.ts](src/project/format.ts) validates JSON without the DOM; [project/download.ts](src/project/download.ts) handles browser export. [files.ts](src/files.ts) preserves both public imports.                                                                                                                                              |
| Add an experimental study                     | Follow the [two-file example](src/experimental/studies/README.md#add-a-study). A complete folder registers itself without an import in the app or a central menu entry.                                                                                                                                                                                |
| Change visual styling                         | [style.css](src/style.css) orders the editor styles in [styles](src/styles/). [Experimental](src/experimental/experimental.css) and [study](src/experimental/studies/studies.css) styles load with their workspace.                                                                                                                                    |

## Interactive paper guide

[Learn](src/app/Learn.tsx) watches `#learn` fragments and lazy-loads the [in-place guide](src/guide/EmbeddedGuide.tsx). A modal dialog keeps the rest of the document inert, and a shadow root isolates the lessons without loading a second page. Both guide entries reuse the [workspace switch](src/app/Navigation.tsx), studio header, theme and controls. [Guide styles](src/guide/guide.css) arrange the chapter list, drawing and inspector. The standalone Experimental button uses the `#experimental` startup fragment. The [standalone entry](guide/index.html) still mounts the same [Guide](src/guide/Guide.tsx) for existing `/guide/` links. [Chapter IDs](src/guide/chapters.ts) are shared by both routes.

[Equations](src/guide/Formula.tsx) defines the numbered, native MathML expressions; chapter components supply the corresponding values from the displayed solver state. [Examples](src/guide/examples.ts) supplies the teaching plans. The [method comparison](src/guide/comparison.ts) uses explicit polygons and a fresh Voronoi partition of the same footprint. The [loss breakdown](src/guide/solver.ts) isolates terms with the actual evaluator. The [optimization chapter](src/guide/Optimization.tsx) runs the chosen weights in a dedicated [worker](src/guide/worker.ts). Neither mode passes the editor project into the tutorial. [Paper references](src/shared/paper.ts) are shared with editor help.

## New plans and project files

[New plan](src/newPlan/NewPlan.tsx) owns an isolated three-step draft. [Boundary parsing](src/newPlan/boundary.ts) normalizes measurements and orientation and checks the polygon with the solver's outline validator. [Room setup](src/newPlan/program.ts) normalizes targets, and [Connections](src/editor/rooms/Connections.tsx) is shared with the editor. A cancellable [worker](src/newPlan/worker.ts) runs graph-aware placement; only the current preview can become an undoable project. Starting optimization reuses normal editor playback.

[Saved plans](src/app/SavedPlans.tsx) uses [named snapshots](src/project/library.ts) in separate local storage keys, independent of autosave. [Data exports](src/project/export.ts) produce project, boundary and room-area files. [Downloads](src/project/download.ts) also handles the SVG clone and PNG encoding.

## Editor state and workers

[useStudio.ts](src/useStudio.ts) composes draft state, the displayed scene and the edit API. The [state modules](src/editor/state/) separate project construction and finish changes, undo/redo, timeline transitions, browser persistence and playback.

- Edits start from what the user sees. [History](src/editor/state/history.ts) keeps complete documents, including their recorded frames. A new edit clears redo. Changing only wall finishing reuses the raw solver timeline.
- [Timeline](src/editor/state/timeline.ts) pairs each frame's `xy` with `owner`. Optimizer moments belong to the **last recorded frame**, not necessarily the displayed frame. [Playback](src/editor/state/usePlayback.ts) replays history before requesting new batches from the [solver worker](src/solver/worker.ts).
- [Autosave](src/editor/state/useAutosave.ts) saves the visible plan and settings, not the undo stack or experimental state. Both JSON import and autosave restoration use the same validator.
- Randomization, alternative search and evolution are replaceable jobs. [useWorkerTask](src/shared/useWorkerTask.ts) binds a [worker task](src/shared/workerTask.ts) to component lifetime. Use a stable factory with `new Worker(new URL(..., import.meta.url))`. Return `continue` for progress and `done` for the final reply. Cancellation and replacement discard stale messages. Streaming playback remains separate because it resumes checkpoints and issues many batches.

## Geometry and optimization

[model.ts](src/solver/model.ts) defines the plan, settings, defaults and frame types. [geometry.ts](src/solver/geometry.ts) computes clipped cells. [objective.ts](src/solver/objective.ts) evaluates costs and gradients. [optimize.ts](src/solver/optimize.ts) applies constrained Adam updates and optional site merging; it remains the public solver entry point.

[straighten.ts](src/solver/straighten.ts) chooses a wall style and fallback order. [Finishing](src/solver/finishing/) separates graph tracing, orthogonal routing, area fitting, assembly, validation and selection. A shared wall has one geometry referenced by both faces. Finishing must preserve the outer boundary, satisfied links and area tolerances. Keep changes to finish styles independent of the loss computation.

## Interactive 3D preview

[HouseButton](src/house/HouseButton.tsx) opens a lazy [viewer](src/house/HouseView.tsx) over the editor or the selected layout preview. The [house model](src/house/model.ts) uses the displayed scene and Experimental assessment, not a second solver. It splits walls at passing door spans for both the [mesh](src/house/building.ts) and walk collisions. Coordinates remain in plan metres; height is the third axis. The [floor texture](src/house/floor.ts) reuses the drawing’s even-odd room paths. The [renderer](src/house/render.ts) uploads the mesh and texture when the model changes, with a [CPU path](src/house/software.ts) for browsers without WebGL 2. The [roof profile](src/house/roof.ts) aligns a single ridge to the footprint and splits the roof, soffits and gable walls at the same folds. Roof style, camera state and furniture variants live only in the dialog.

## Experimental workspaces

[Experimental.tsx](src/experimental/Experimental.tsx) assembles the [layout controls](src/experimental/layouts/) and study host. The search hook owns the cancellable job; the view hook derives the current, candidate and before-moves previews. [View](src/experimental/view.ts) is the shared contract. [checks.ts](src/experimental/checks.ts) scores the displayed geometry with the same checks used in search.

[Draft history](src/experimental/layouts/draft.ts) keeps edits separate from the editor and from generated alternatives. [Manipulation](src/experimental/layouts/manipulation.ts) constrains geometry and validates manual placements, retaining the same scene as the report so shared-door identity survives undo. [Search](src/experimental/search.ts) records the starting sites, every initial Adam step and each accepted proposal plus refinement steps for [replay](src/experimental/layouts/Replay.tsx). Solver loss and finished-layout ranking costs are independent.

[Studies](src/experimental/studies/Studies.tsx) handles workspace selection, not feature logic. Visited panels use React Activity to keep local controls without running hidden effects. A study can offer a compatible plan through `editLayout`; it goes into the temporary draft, not directly into the editor. Each study declares its group, order and writable layers locally. The [registry](src/experimental/studies/registry.ts) loads metadata eagerly and the active panel lazily. The [host state](src/experimental/studies/host/state.ts) scopes shared geometry and pinned results to their source preview. Keep study-specific controls and model code in the study's folder; never import a sibling study.

### Differentiable power diagrams

The [power study](src/experimental/studies/power/) owns the weights, grouping, targets and replay. The shared solver accepts optional per-site weights for clipping and objective derivatives. `evaluate` still builds an ordinary Voronoi diagram; `scorePartition` scores either partition. The weighted Lloyd integral includes the moving-edge contribution, even across two sites of the same room. The connectivity penalty differentiates the current attraction pairs, not changes in adjacency.

[Joint Adam](src/experimental/studies/power/optimize.ts) uses the position and weight derivatives directly. In constrained mode, [Newton balancing](src/experimental/studies/power/balance.ts) first solves `A(x,w) = target`. The [implicit gradient](src/experimental/studies/power/gradient.ts) solves `A_wᵀ λ = E_w` and returns `E_x − A_xᵀ λ` without differentiating the Newton iterations. Both solves use the same symmetric area Jacobian. Each shared edge contributes its length divided by twice the distance between generators to a graph Laplacian. Adding a constant to all weights changes nothing, so the solve fixes one weight and recenters the result.

The [study worker](src/experimental/studies/power/optimize.worker.ts) pairs each weighted frame with an ordinary Adam frame. Site ownership stays fixed and neither trajectory goes through wall finishing. No editor state or saved frame carries experimental weights.

## Verification

Run `npm test` and `npm run build`. For smaller checks:

```sh
node --experimental-strip-types --test tests/studies.test.mjs
node --experimental-strip-types --test tests/edits.test.mjs tests/studio.test.mjs tests/workerTask.test.mjs
node --experimental-strip-types --test tests/optimizer.test.mjs tests/straighten.test.mjs
```

The study test loader discovers each installed folder's tests. Test new shared state with a synthetic study as well as with a real panel, so feature removal remains supported.
