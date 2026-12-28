# Settings and file formats

[VoronoiFP](../README.md#documentation) · [Tutorials](tutorials.md) · [Developer configuration](development.md#configuration)

## What survives a reload

| Data                                                                                                               | Where it lives                | How to keep it                                                                                          |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| Current layout, room targets and locks, site ownership, links, solver settings, enabled experiments, applied doors | The editable project          | Autosave, **Save as…** or **Export → Editable project**                                                 |
| Named copies, experiment presets and study menu changes                                                            | Browser storage for this site | Keep the same browser profile and origin. Download editable projects before clearing site data.         |
| Theme, playback defaults, FPS badge and opted-in layers                                                            | Browser preferences           | Change them independently of the plan. They do not travel with project JSON.                            |
| Recorded solver frames, undo/redo, door trials, study drafts, camera and render options                            | Current session or workspace  | Apply results you want to keep. Save a project, trace, drawing or render as appropriate before leaving. |

Autosave coalesces rapid edits and tries to flush on hide or exit. An untouched tab does not save on launch. If you edit in two tabs, the last autosave wins. A blocked or full store can prevent a save. **Export → Editable project** is the portable backup; a named browser copy is not a substitute.

## Browser preferences

Open **Floor plan → plan name → Preferences**. Changes take effect immediately. **Reset theme & playback** restores the first three rows below. It leaves saved work, layer choices, the FPS badge, study menus and presets untouched.

| Control                            | Default           | Scope                                                                                                                                                                                                |
| ---------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Theme                              | Use system theme  | Light or Dark overrides the OS. The header control uses the same setting across workspaces, Learn and other tabs.                                                                                    |
| Playback speed                     | 1×                | 0.25×, 0.5×, 1×, 2×, 4× or 10×. Floor plan and its live 3D timeline share the last choice. It does not change the optimizer, Doors trace or study replay.                                            |
| Loop optimization when entering 3D | On                | Applies on entry from Floor plan. The loop button in 3D changes only the current visit. Doors and Experimental provide snapshots without this timeline.                                              |
| Layers → Remember layers           | Off per workspace | Enable separately in Floor plan and Doors. Saves current switches and subsequent layer edits, including Doors map opacity. Turn off to stop remembering; the current view stays put until you leave. |
| 3D renderer badge                  | Expanded          | Use **−** to minimize or the gauge to restore. A dash for FPS means the renderer is idle.                                                                                                            |

The editor normally shows labels, dimensions, openings and grid. **Sites** temporarily shows cells and points and hides labels and openings. Doors normally shows labels, dimensions and map arrows, with opacity at 77%. Routes, samples, furniture, mesh and trails start off. Some options require a valid layout or a recorded search.

## Floor plan parameters

These are the ordinary [model defaults](../src/solver/model.ts) and [allowed ranges](../src/solver/limits.ts), not a promise that every example starts with them. **Parameters → Reset** applies the solver defaults to the visible layout as an edit, including clearing optional experiments and wall settings. It does not reset browser preferences.

| Control            | JSON key         |      Default | Range or choices                                                                     |
| ------------------ | ---------------- | -----------: | ------------------------------------------------------------------------------------ |
| Area matching      | `area`           |            1 | 0–2                                                                                  |
| Wall length        | `wall`           |          0.2 | 0–1                                                                                  |
| Connectivity       | `topology`       |            1 | 0–2                                                                                  |
| Lloyd relaxation   | `lloyd`          |          0.1 | 0–1                                                                                  |
| Learning rate      | `learningRate`   |         0.05 | 0.001–0.5                                                                            |
| Max iterations     | `iterations`     |          250 | 1–2,000, integer                                                                     |
| Merge nearby sites | `mergeSites`     |          Off | Boolean; inactive with power diagrams                                                |
| Merge distance     | `mergeDistance`  |       0.75 m | 0.05–10 m                                                                            |
| Wall finish timing | `wallMode`       |       `auto` | `auto` (At end), `paused` (On pause), `off`                                          |
| Wall style         | `wallStyle`      | `orthogonal` | `orthogonal` (90°), `nearest`, `mixed`, `angled`, `curved`                           |
| Smoothing          | `wallSmoothness` |           75 | 5–100                                                                                |
| Experiments        | `experiments`    |      All off | [Switches, controls and their effects](experiments.md#try-experiments-in-floor-plan) |

Changing a weight or merge setting starts a run from the visible frame. Rewind first to compare the same starting point. Wall finishing can reuse the recorded raw frames. New plan requires at least one positive weight; an existing project with all four weights zero can still be opened.

## Doors search

The [door optimizer](../src/doors/parameters.ts) has separate settings. The starting method is MCMC with 200 iterations, 100 sample points and seed 0. Select **Fine-tune** to adjust the method-specific schedule. **Trace CSV** records the settings and trials. Save the input project separately. Applying the best result stores door positions and width, not the search settings or trace. See [the comparison workflow](doors-and-3d.md#optimize-doors-with-flowportals).

## Ray-traced images

In **3D → Export & render → Render image**, choose a style other than Blueprint and enable ray tracing. The [quality presets](../src/house/raytrace/quality.ts) control PNG rendering, not model geometry or the live renderer.

| Quality  | Texture size | Samples per pixel | Soft contact shadows |
| -------- | ------------ | ----------------- | -------------------- |
| Standard | 2K           | 4                 | Off                  |
| Ultra    | 4K           | 16                | On                   |
| Custom   | 2K or 4K     | 1–64              | Optional             |

Resolution sets output pixels. Texture size affects material detail and memory use. More samples take longer. If rendering stalls, try Standard and a smaller output first.

## Editable project JSON

Start with [Studio Flat](../examples/studio-flat.json), a complete two-room file. Open it through the plan name → **Open project JSON**. For **only** the boundary, use **New plan → Import** instead. The [project reader](../src/project/format.ts) is authoritative; the editor accepts project uploads up to 500,000 bytes.

- `plan.outline` is one simple polygon of `{ x, y }` points in metres. X increases rightward and Y downward. No holes. See [boundary formats](editor.md#drawing-and-file-formats) for CSV, JSON, planar GeoJSON and SVG.
- `plan.rooms` contains 2–12 entries with `name`, [icon](../src/presets/rooms.ts), six-digit hex `color`, positive `target` in m² and optional `locked`. Room IDs are zero-based indices. `plan.links` contains requested pairs, not proof of adjacency.
- `plan.xy` is flat: `[x0, y0, x1, y1, …]`. `plan.owner[i]` is the room for site `i`. Every room needs a site; there are at most 128. Change coordinates and ownership together.
- `plan.buildingType`, per-room `powerWeights` and `doorLayout` are optional. Door centers follow link order. A placement must still fit the reconstructed walls.
- `settings` includes the four weights, learning rate and iteration count above. Optional `finished: true` at the top level requests finishing on restore. It does **not** store the old iteration number, Adam moments or replay history.

SVG and PNG capture a drawing; GLB captures a 3D model. Neither the [room area CSV](../src/project/export.ts) nor the boundary file can reconstruct a full project.
