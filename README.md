# VoronoiFP

VoronoiFP is a browser-based floor plan editor. Drag rooms and walls, set target areas and connections, then replay the optimization to see how the layout changes. The TypeScript solver runs locally, without a backend or API keys.

**[Open the app](https://wxy.one/)** · **[Project page](https://cgenglab.github.io/en/publication/pg24_floorplan/)** · **[Paper (Eurographics)](https://doi.org/10.2312/pg.20241296)** · [Paper PDF](https://www.dropbox.com/scl/fi/culi7j1v14r9ax98rfmd6/2024_pg24_floorplan.pdf?rlkey=s5xwncuybrtsj5vyphhn61u0h&dl=0) · [Original Rust implementation](https://github.com/nobuyuki83/floor_plan)

[Architecture and module map](ARCHITECTURE.md) · [Add or remove a study](src/experimental/studies/README.md)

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

These are schematic layouts, not construction or code-compliance drawings. See [Solver and limitations](#solver-and-limitations).

## Quick start

1. [Open the app](https://wxy.one/), or [run it locally](#run-and-test). It starts with the **Modern House** example at iteration 64.
2. Press **Space** to run the remaining iterations. Drag the timeline to look back at earlier steps.
3. Drag a wall, or click a room and change its target area. Press **Space** again to optimize from there.
4. Open **Doors** to improve the openings, or **3D** to look around the result.
5. Choose the plan name → **New plan** to use your own boundary and rooms.

## Contents

- **Use the app:** [New boundary](#start-from-a-new-boundary) · [Working with plans](#working-with-plans) · [Save and export](#save-and-export) · [Doors](#optimize-doors-with-flowportals) · [3D](#explore-in-3d) · [Keyboard shortcuts](#keyboard-shortcuts) · [Appearance](#appearance)
- **Go further:** [Experiments in Floor plan](#try-experiments-in-floor-plan) · [Experimental workspace](#experimental-workspace-not-part-of-the-2024-paper) · [Living Maze](#living-maze) · [Interactive paper guide](#interactive-paper-guide) · [Solver and limitations](#solver-and-limitations)
- **Develop:** [Run and test](#run-and-test) · [Project structure](#project-structure) · [Cloudflare Pages](#cloudflare-pages) · [Reference](#reference) · [Contributing](#contributing) · [License](#license)

## Start from a new boundary

![The New plan dialog on its second step, with a graph of five linked rooms beside their target areas](docs/images/new-plan.webp)

Open the plan name → **New plan**. Changes in the setup dialog do not replace the editor plan until you create the new one. Cancel or press Escape to discard the draft. After creating the plan, Undo returns to the previous document.

1. **Boundary** — Choose **House**, **Apartment**, **Office**, **Shop**, **Hospital** or **Department store**. Each starts with a suggested size, rooms, target proportions and connections. Start with a rectangle, reuse the current outline, or choose **Draw** or **Import**. Check the width, depth and area before continuing. **Edit corners on grid** also works for imported shapes.
2. **Rooms & graph** — Choose 2–12 rooms. Change each icon, color, name and target area. Click two graph nodes to toggle a requested shared wall; select **Star**, **Chain** or **Clear** for a different starting graph. **Fit areas** rescales targets proportionally to the footprint, which also happens on creation. You can reuse the current room list and graph with fresh, unlocked sites.
3. **Preview** — The worker arranges sites according to the graph and area targets. Compare seeds, inspect missing connections, and adjust the site count, iterations, learning rate, wall finish and objective weights. **Create plan** starts paused at iteration 0; **Create & optimize** runs the normal editor optimizer from the displayed layout. Connections are goals, not guarantees.

### Drawing and file formats

- **Draw**: click or tap corners in sequence, then click the first corner or **Close outline**. Enter precise X and Y values instead if needed. Drag a corner, click a closed edge to insert a point, or select a corner to update or remove it. Shift-drag to pan, use the zoom and fit buttons, or hold Alt to bypass snapping.
- **Import**: upload or paste one polygon (up to 500 KB). Try the [125 m² example](examples/house-boundary.csv). CSV or plain text takes one `x,y` or `x y` pair per line with an optional `x,y` header. JSON accepts an array like `[[0,0],[12,0],[12,8],[0,8]]`, an `outline` of points, or an editable project's outline. Local, planar GeoJSON Polygon coordinates are supported; geographic coordinates are not reprojected.
- SVG accepts a VoronoiFP drawing or a single untransformed rectangle, polygon, closed polyline or straight path (`M`, `L`, `H`, `V`, `Z`). Use **Fit width** to calibrate arbitrary drawing units. Curved paths, multiple outlines and holes are not supported.
- Coordinates increase rightward and downward. Input defaults to metres; JSON can specify `units` as `m`, `cm`, `mm` or `ft`. A width override scales both axes, and **Move to the origin** subtracts the minimum X and Y. Either winding and an optional repeated closing vertex are accepted. Use 3–128 corners, at least 5 cm per edge, no crossings and more than 1 m² of area.

## Working with plans

### Example plans

Open the plan name → **Example plans**. Start with **Studio Flat** to see what one wall does, then work down the menu. Each example adds rooms and sites. You can also download the linked projects and use **Open project JSON**.

| Example                                          | Rooms | Try this                                                                                             |
| ------------------------------------------------ | ----: | ---------------------------------------------------------------------------------------------------- |
| [Studio Flat](examples/studio-flat.json)         |     2 | Press **Space** and watch the wall move toward the studio’s 20 m² target.                            |
| [Corner Shop](examples/corner-shop.json)         |     3 | Press **S** and move one of the two sites that form the sales floor.                                 |
| [Small Office](examples/small-office.json)       |     4 | Trace both paths from reception to the meeting room in **Connections**.                              |
| City Apartment                                   |     5 | Change the bedroom target and optimize with the entry sites locked.                                  |
| Curved Pavilion                                  |     6 | Compare **90°** and **Nearest wall** along the rounded outline.                                      |
| Modern House                                     |     7 | Rewind from step 64, then replay the full 250-step run.                                              |
| [Hospital Wing](examples/hospital-wing.json)     |     8 | Open **Doors** and follow the routes from reception along the central corridor.                      |
| [Department Hall](examples/department-hall.json) |    12 | Compare **Curved**, **Angled** and **90°** partitions around the gallery on the same 5,164 m² floor. |

### Edit and replay

- **Modern House** remains the opening example. Choose **Randomize** for a different starting layout with a reproducible seed and site count.
- Click a room to change its name, icon, color, target area or site lock. In **Rooms**, switch between **Current**, **Target** and **Difference** (current minus target, in m²). Editing a target redistributes the remaining area proportionally. Changing the outline keeps the target ratios.
- **V** selects. Drag a room to translate its sites, or a partition to move the adjacent pair of sites. **H** pans. Scroll or use **+** and **−** to zoom, and press **0** to fit. On touchscreens, pinch to zoom or slide two fingers to pan in any tool. **B** edits the outline: drag corners, click edges to split, double-click a corner to remove. Hold Alt to bypass the 0.1 m snap. **S** exposes Voronoi sites: click a room to add a site, drag a dot to move it and double-click to remove it. Each room retains at least one site.
- Select two nodes in **Connections** to toggle a requested shared wall. A dashed edge means that pair is not currently adjacent. A lock fixes site coordinates during optimization, not the entire room boundary. Doors and windows do not constrain generation. Use **Doors** to optimize openings on the displayed walls.
- **Space** starts/pauses, arrow keys step, and the timeline and loss plot replay previous iterations. Edits start a new timeline from the visible layout. Undo/redo restores earlier edits and their histories. Use the layer menu to inspect cells and toggle annotations.
- **Merge nearby sites** is off by default. Enable it in **Parameters**, choose a **Merge distance** (default 0.75 m), and start optimization. Press **S** to see the cells; the panel reports how many sites remain and how many merged. To compare runs from the same starting layout, rewind to iteration 0 before toggling. Changing the switch or distance starts a new timeline from the visible frame, just like the loss weights.
- **Parameters → Wall finish** controls timing separately from shape. **At end** fits the last frame, **On pause** previews any paused frame, and **Off** shows the raw cells. Choose **90°** (default) for axis-aligned walls where possible, **Nearest wall** to run each partition parallel or perpendicular to its closest outer wall, **Mixed** to pick the best of these directions for every wall, **Angled** for fewer straight segments at arbitrary angles, or **Curved** for smooth transitions between them. Increase **Smoothing** to remove smaller zigzags and round bends more broadly. Choose **Preview on pause** to try different finishes without starting a new timeline. The footprint and Voronoi generators do not change.
- Autosave reopens the latest plan after a reload or closed tab. If several tabs are edited, the last change wins. If the browser can't store it, the editor asks before you leave. Missing, corrupt or outdated autosave data opens **Modern House** instead.

## Save and export

The latest project is autosaved. Use **Save as…** (Ctrl/⌘+S) to keep independent named copies in this browser. **Saved plans** shows the most recent copies first and lets you reopen or delete them. Replacing or deleting a named copy requires confirmation. Clearing browser storage can remove these copies.

Use **Export → Editable project** to back up the visible plan, building type, site assignments, graph, targets and settings; reopen it with **Open project JSON**. Use **Boundary (.json)** or **Coordinates (.csv)** to reuse just the outline in metres. **Room areas (.csv)** compares current and target areas, differences, site counts and locks. SVG and PNG export the drawing without hover and selection marks. Exports and named copies do not include the replay or undo stack.

## Optimize doors with FlowPortals

![Original and optimized door positions side by side with walking heatmaps, next to the flow score and its history](docs/images/doors.webp)

1. In **Floor plan**, run **Optimize** or pause on a layout you like. Select **Doors** (also available as **Optimize doors** at the end of a run). This uses the visible walls, including any wall finish, without moving the sites.
2. Check **Door width** and **Fixed entrance**. Each requested connection needs a straight span or a continuous curved section wider than the door. Curved exterior walls also offer fixed entrances. All rooms must be connected and in one piece. Orange marks the openings; teal marks the fixed entrance. Department stores start with 2.4 m passages (narrower on short walls) and allow widths up to 4 m where they fit. The entrance starts at the center of the widest usable frontage of the entry room. Interior positions favor clear approaches on both sides and shorter walks to the entrance and room centers. Saved positions take priority.
3. Inspect the starting score and histogram of walking distances. **MCMC** can turn corners along walls shared by the same two rooms. **Gradient descent** and **Adam** stay on the starting spans. Set the iterations, sample count and temperature or learning rate. Expand **Fine-tune** to change the random seed, cooling, step size, probe distance or decay and see the first → last schedule.
4. Choose **Optimize doors** (`Ctrl`/`⌘` + `Enter`). The gray line follows trial scores, the green line the best score so far. The drawing shows each proposal, even if rejected. An accepted move is not necessarily an improvement.
5. Pause (`Space`), step (`←` / `→`), scrub the chart or timeline, or choose **Live** to catch up with the worker. Pausing playback does not pause computation. Choose **Compare best plan** when available, or let playback finish. **Replay** uses recorded trials, not a new search.
6. Compare **Original** and **Optimized** side by side. Pan or zoom either drawing to move both. Click a plan caption to enlarge it; click again to restore the pair. Open **3D** to inspect the selected placement (optimized when both are visible).
7. To test the effect of shrinking steps, export **Trace CSV**, choose **Parameters**, set **Step decay** to 1 and rerun without changing any other inputs. The CSV records step zero and every trial, including settings, scores, decisions and door centers in link order. Save the input plan separately for reproduction.
8. **Apply optimized plan** saves only the validated minimum as one undoable edit. Other frames keep their own walls. Autosave, named copies and project JSON include the applied positions, not the temporary trace. Visiting **3D** preserves the Doors session. Returning to **Floor plan** without applying discards the preview.

### Visualize walking patterns

Switch maps at the top of the drawing, including during playback. Hover or tap a map for a local reading. Comparisons share one color scale, even when one plan is enlarged.

- **Heatmap** accumulates length along walking paths and smooths through open grid links only. Warm colors mean more traffic, not a crowd simulation. Setup and comparison use every trip. Playback uses the exact preview paths (up to 10) and labels the count.
- **Gradient** estimates walking distance to the fixed entrance through the displayed doors. Arrows point toward the entrance along the grid path.
- **Detour** subtracts the unobstructed distance on the same grid. A warm patch identifies where partitions add the most walking, not necessarily where people walk most often.
- **Layers** controls opacity, arrows, room labels, dimensions, walking routes, sampled points, the navigation mesh and door trails (teal for accepted moves, rust for rejected moves). Optional furniture stays at its starting fit for comparison. **Plan** removes the map without discarding those settings.

This uses the [FlowPortals browser engine](https://github.com/WvXY/FlowPortals) and its local WebAssembly triangulator, not the 2024 paper's objective. The normalized **flow score** combines sampled walking distances and access from the fixed entrance to the interior doors. Lower is better; the two distances in metres may trade off. Each of N uniformly sampled points connects to its successor, giving N − 1 trips. At most 10 route lines are drawn. The 128-cell map grid is a display approximation, not the scoring mesh. Furniture, swing collisions and building codes are not part of the search. The triangulator accepts at most 128 wall segments after splitting, including the perimeter and sampled curves. Doors approximates smooth bends with short straight chords for routing. The inspector flags this approximation: routes near bends may differ from the drawing. Trial and saved centers are mapped back to the sampled curve. MCMC can move between neighboring curved sections; Adam and gradient descent optimize along the starting section. If the plan still exceeds the limit, try a simpler wall finish. Deploy the entire build including `flowportals/`.

**Engine updates:** [Sync FlowPortals](.github/workflows/sync-flowportals.yml) checks the public FlowPortals `main` branch every four hours. Run it immediately from **Actions → Sync FlowPortals → Run workflow**. A changed browser engine must pass the tests and production build before an update PR is opened or refreshed. Review and merge the PR to use it. See [setup, scope and local updates](src/doors/flowportals/README.md).

## Explore in 3D

![Eye-level view across a furnished living room, with a plan of the rooms in the corner](docs/images/3d-walk.webp)

Select the **3D** tab after **Floor plan** or **Doors** to explore the displayed layout. After applying doors, you can also choose **Explore in 3D** on the plan. From **Experimental → Layouts**, the tab shows the selected preview with its proposed doors and furniture. Return to the source tab to continue editing. The viewer runs locally and requires no model download.

- **Renderer:** On HTTPS or localhost the viewer tries WebGPU first, with four-sample antialiasing and directional shadows. The top-right badge shows the active renderer and FPS while the view changes. A dash means the viewer is idle, not redrawing the same frame. Use **−** to minimize the badge and the gauge icon to restore it. Your browser remembers that choice. If WebGPU is unavailable or the device is lost, the viewer switches to WebGL 2, then software (CPU), without changing your plan or viewpoint. WebGPU and WebGL 2 cache directional shadows, including foliage cutouts. The CPU fallback uses baked contact shadows and reduces resolution during motion, then sharpens the view once you stop.
- **Ray tracing:** Toggle **Ray tracing** beside the style selector for a preview with ray-traced sun shadows, window reflections and subtle floor reflections. The regular renderer stays responsive during motion. When you stop, the badge shows progress until the preview is ready. Under **Export & render → Render image**, enable **Ray tracing** independently of the preview. **Standard** uses four samples per pixel. **Ultra** uses 16, adds soft contact shadows and generates a 4096 × 4096 material atlas, a 4096 × 4096 floor texture and a higher-resolution sky just for the PNG. Adjust the **Samples per pixel** slider (1–64), **Texture resolution** (2K or 4K), or **Soft contact shadows** to switch to **Custom**. For example, try 4K textures with eight samples for fine material detail at half the sample count of Ultra. Image resolution is independent. More samples take longer and 4K textures use more memory; use **Cancel render** to stop. Ray tracing runs locally on the CPU in a worker and is not used for Blueprint.
- **Surroundings:** The tree button beside the render style switches between a landscaped site and a plain background. The sidewalk, paving and planting follow the footprint and entrance, with benches and a crossing at commercial sites. Daylight and Golden hour include a procedurally generated panorama with cloud banks, hills and a distant treeline. These are illustrative surroundings, not surveyed property lines or changes to your plan.
- **Materials:** The viewer generates its materials locally from seeded noise, distance fields and geometric patterns. These create masonry joints, wood grain, plaster, stone, woven fabrics, asphalt, framed prints and plant silhouettes without loading image files. Clay rolls and slate bevels follow the actual roof courses, even where a hip cuts a tile short. A worker generates them once and the viewer reuses them across camera and style changes. Glazing responds to the viewing angle on GPU renderers.
- **Building lights:** The bulb button switches room lights, pendants, bedside lamps, entrance lights and path posts on or off. Try **Night** in Exterior or Walk for the strongest effect. Removing the ceiling in Walls or Cutaway hides its fittings but keeps their light. Clay model and Blueprint do not use artificial lighting.
- **Render style:** Compare **Daylight**, **Golden hour**, **Night**, **Clay model** and **Blueprint** in orbit or while walking. These change the lighting, materials and backdrop, independently of the building type and roof. Blueprint emphasizes edges and uses a metre grid on GPU renderers. Styles are local to the viewer.
- **Exterior** shows the whole building. For houses, **Roof → Auto** suggests a clay gable for simple outlines, a hipped roof around wings and courtyards, a barrel vault for rounded plans, or a single slope for long narrow buildings. Other building types start flat. Override the suggestion with any of those shapes, a slate gable or a flat roof. Choose **Low**, **Medium** or **Steep** pitch on a raised roof. The same roof is visible in Walk. Building type also sets ceiling height, glazing and finishes. Room types determine furnishings, including office workstations and conference tables, retail displays and checkouts, or clinical beds and waiting benches.
- **Orbit:** Drag to rotate, Shift-drag to pan, and scroll or pinch to zoom. Switch to **Walls** to lift the roof or **Cutaway** to lower the walls. In either view, toggle furniture, shuffle its placement or restore the original arrangement. The automatic fit groups seats around tables, aligns appliances and favors space for opening cabinets, pulling out chairs and walking between doors.
- **Furniture style:** With furniture visible in **Walls**, **Cutaway** or **Walk**, choose **Nordic**, **Mid-century**, **Loft** or **Japandi**. These change silhouettes, materials, rug patterns and framed artwork without moving pieces or changing their collision footprints. Full walls show prints on clear stretches away from glazing, doorways and tall cabinets. Tabletop accents follow their furniture; window boxes on residential facades follow the surroundings toggle.
- **Walk:** Move with WASD or the on-screen arrows. Drag or use the keyboard arrows to look around. Walls, windows and visible furniture block movement. Use the map or room menu to jump to a clear spot, even in an unconnected room.
- **Walk through an optimization:** Open **Floor plan → 3D → Walk** and press **Optimize** (or **Replay** at the end). If the optimizer is already running, it continues when you enter 3D. Try **0.25×** to watch partitions move, doorways appear and furniture refit. Use **Space** with the view focused to pause or resume. Rewind to see the biggest changes near the start, or drag the iteration slider. Loop is on by default in 3D; switch it off to stop at the last iteration. The camera stays in place unless something moves into it, in which case it shifts to a clear spot. Pause for full detail. The same controls work in Orbit, especially **Cutaway**. Exporting or leaving 3D pauses the shared Floor plan timeline at the displayed iteration. Doors and Experimental previews remain snapshots.
- **Export & render → 3D model:** Download the current layer as a GLB (glTF 2.0) file in metres, with furniture as shown, glazing and embedded procedural finishes. Choose **Exterior** to keep the roof or **Cutaway** to expose the rooms. With surroundings visible you can include a bounded lot and landscaping. With the bulb on, the file includes emissive fixtures and standard `KHR_lights_punctual` point lights. The sky and sun stay in the viewer.
- **Export & render → Render image:** Choose a style and pixel dimensions, then **Render PNG**. The still keeps the current orbit or walk camera, aspect ratio and surroundings, without the controls or FPS badge. The largest option is capped at the pixel count of a 4K UHD frame. Both exports are created locally.
- **Fullscreen:** Use the expand button next to **Export & render** to fill the screen (or the browser window where fullscreen is unavailable). The controls float over the scene. Use the same button or **Esc** to exit without changing the camera.
- **Reset view** or **0** resets the camera. Outside fullscreen, **Esc** leaves Walk, then returns to the previous tab. Edits still happen in 2D; the camera and temporary furnishing changes never affect the saved project.

This is a single-storey schematic model. It uses the footprint and displayed partitions, including sampled curves. Wall heights, windows, finishes and roof geometry are illustrative. The roof and pitch choices last until you leave 3D. Older projects without a building type use the house defaults. The editor uses applied FlowPortals positions for doors, collision checks and furniture landings. Without an applied layout, department stores use the same starting positions as Doors and 3.2 m high openings. Other buildings use the default Experimental room brief rather than the illustration's arcs. On a curved facade, windows are fitted automatically between junctions, leaving solid returns and reserving the entrance bay. Their width and position favor the building’s glazing target while avoiding tiny end panes. The frames and glass follow the wall. A requested link without a usable span stays closed. Camera clearance and jump points are not accessibility or egress checks.

## Keyboard shortcuts

| Where                    | Keys                                  | Action                                      |
| ------------------------ | ------------------------------------- | ------------------------------------------- |
| Floor plan               | `Space`                               | Start or pause the optimization             |
| Floor plan               | `←` / `→`                             | Step through iterations                     |
| Floor plan               | `V` / `H` / `B` / `S`                 | Select, pan, edit the boundary, edit sites  |
| Floor plan               | `Delete` or `Backspace`               | Remove the selected boundary corner         |
| Floor plan               | `+` / `−`, `0`                        | Zoom in or out, fit the plan to the canvas  |
| Floor plan               | `Ctrl`/`⌘` + `S`                      | Save a named copy                           |
| Floor plan, Experimental | `Ctrl`/`⌘` + `Z`, add `Shift` to redo | Undo or redo                                |
| Doors                    | `Ctrl`/`⌘` + `Enter`                  | Optimize doors                              |
| Doors                    | `Space`, `←` / `→`                    | Play or pause, step through trials          |
| 3D from Floor plan       | `Space`                               | Play or pause with the view focused         |
| 3D                       | `W` `A` `S` `D`                       | Move in Walk                                |
| 3D                       | Arrow keys                            | Turn the camera                             |
| 3D                       | `+` / `−`, `0`                        | Zoom in Orbit, reset the view               |
| 3D                       | `Esc`                                 | Leave Walk, then return to the previous tab |

## Appearance

Use the moon or sun in the header to switch between dark and light. The adjacent arrow lets you choose **Use system theme** (the default), **Light**, or **Dark**. The setting is shared across Floor plan, Doors, Experimental, and Learn in this browser. It does not change project colors or exported drawings.

## Try experiments in Floor plan

Open **Floor plan → Parameters → Experiments** or **Experimental → Floor plan experiments** (the flask). Search by name or description, filter by effect, or choose **Enabled** to review just the active switches. Changes stay in the dialog until **Apply to Floor plan**. The footer tells you if applying will start a new timeline or refit walls. **Turn all off** keeps your tuning for later. Select any result in Parameters to reopen its settings.

Choose **Edit** on any experiment, even when it’s off. **Apply to Floor plan** saves its values without turning it on. **Restore defaults** resets that experiment’s controls in the draft and leaves the switches alone. Aisle width and the test room, when shown, are shared with other live checks.

To reuse settings, enter a **Preset name** and choose **Save preset**. Select a saved name to load it into the draft. Saving or deleting a preset affects this browser immediately, independently of applying or cancelling the project draft. Presets are separate for each experiment and never change its switch. If a saved room cannot be matched in another plan, the current selection is kept and a warning appears.

Everything starts off. Switches and controls persist in autosave, named copies and editable JSON. They are independent of the browser’s **Study menu** and temporary study inputs. In **Studies**, a check mark identifies an experiment enabled in Floor plan. The **Floor plan** switch toggles live checks immediately; optimization and finish changes open a review first. The settings button beside it opens that experiment without changing it. Neither action applies the Experimental draft.

**Optimization & finish** changes the real run:

- **Spatial fields** steers unlocked sites of one room toward or away from a point, shown with a + or −. Enter percentages from the left and top of the footprint bounds and choose the strength.
- **Power diagrams** runs joint Adam with one weight per room. Positions can be locked while weights still adjust boundaries. Merging is suspended. The current weights are saved with the plan; disabling this mode returns to ordinary Voronoi cells.
- **Design evolution** tests three seeded mutations of the Adam proposal every five steps, starting at step 1. It keeps only a lower-loss candidate that preserves existing requested contacts and does not add room components. This is a single-layout version, not the study’s manual parent selector.
- **Curve optimization** selects the curved finish and refines tangent positions when walls are fitted. Use **Wall finish → On pause** to inspect intermediate frames. Choosing another style or turning off finishing disables refinement.

Changing a position or weight solver starts a fresh timeline from the **visible** iteration. Undo restores the earlier run. To compare against the ordinary solver, rewind to step zero before switching modes and run **Optimize** again with the same inputs. A setting can improve one metric and worsen another.

**Live checks** measure the current frame on a separate worker. The panel labels the sampled step; intermediate frames may be skipped while running. Pause or scrub to measure a particular layout. The checks use the displayed rooms and automatically fitted furniture, not the temporary sketches or manual scenarios in Studies. Use **Test room** to override the largest room for local checks. Results are diagnostic and do not change the loss, sites, or replay.

## Experimental workspace (not part of the 2024 paper)

![The Experimental workspace comparing the current plan with three generated options and their plan checks](docs/images/experimental.webp)

[Experimental roadmap and demo](ROADMAP.md) · [Edit or remove studies](src/experimental/studies/README.md)

Select **Experimental** in the header. This pauses playback and opens a working copy of the displayed frame. **Floor plan** discards the temporary workspace. **Apply layout** transfers the selected sites, ownership, room targets, locks and connections as one undoable edit, using the editor’s own settings. Manual furniture, study layers and search settings are not saved with the project.

### Living Maze

Choose **Experimental → Maze** (or open the app with `#maze`). Try **First person → Night with flashlight → Every 8s → Play**. The teal arrow is you, purple arrows are stairs, and the orange flag is the exit on the top floor. The maze is a temporary game, not an edit to the floor plan.

- **Generate:** Choose **Voronoi** or **Grid**, a boundary, a target of 16–120 cells per floor, one to four floors and a seed. **Plan** uses the current Layouts outline, including concave shapes. Draw or import your own in **New plan** first. The actual count can vary at the boundary. If the outline is too narrow, change the density or shape. Use the dice for a different seed. On small screens open the sliders button for settings.
- **Play:** Tap an adjacent teal cell on the map or use the arrow keys. In **First person**, move with WASD, drag or use left/right arrows to turn, or hold the on-screen controls. The main **3D** button also enters first person while Maze is selected. Use **E** or **Use stairs** on a landing. Previewing another floor on the map does not move you. **Space** pauses or resumes with the board focused. Restart restores the starting walls. The finish shows elapsed time, moves, distance, cells visited, shifts and the original shortest route in moves.
- **Explore:** **Fog of war** shows visited cells and their open neighbors. The eye on the map shows current sight lines. **Solution** reveals the route from your position, including the route on each floor, and gives turn hints in first person. Fog and Solution are mutually exclusive.
- **Living walls:** Choose **Shift walls** or an interval of 4, 8, 15 or 30 seconds of play. A shift exchanges two passages on your floor without cutting off the exit. It leaves your cell and standing space alone. If no safe exchange exists, move to a different cell. **Manual** stops automatic shifts.
- **Optimize difficulty:** Choose Easy, Balanced or Hard. A worker compares the starting layout with up to 12 other passage layouts on the same cells, targeting 0, 50 or 100 respectively. The score combines route length, decisions, dead ends and sampled sight distance. It is a game heuristic, not a prediction of human performance. The result starts a fresh run. The seed controls the initial cell pattern and carving; the separate passage seed identifies a selected carving on that pattern.

### Edit a draft

- **Rooms**: drag a room or partition. **Room rules** lets you change the target area, lock or unlock generators, and edit the **Connections** graph. The other rooms’ targets rescale proportionally.
- **Sites**: drag a dot, click empty space inside the plan to add one, or select a dot and choose **Remove site**. You cannot remove the last site in a room. The drag preview shows raw cells; wall finishing runs on release.
- **Furniture**: drag a piece or select it and choose **Rotate 90°**. Edits must respect walls, gaps, door landings and paths between doors. Manual positions appear in the 3D preview and Studies for this draft. Changes to the geometry or brief, and new search results, perform a fresh fit.
- Focus the map and press Enter to cycle selections, arrows to move and Shift for a larger step. The draft has its own undo/redo buttons and Ctrl/⌘+Z or Shift+Ctrl/⌘+Z. Editing an option copies it into **Draft**, leaving its original result available for comparison.

### Optimize and replay

- **Customize** changes the random seed, number of starts, iterations, site change rounds, refinement steps and diversity bonus. The four solver weights and learning rate steer the Adam updates. **Ranking priorities** multiply the costs used to select finished layouts. A zero multiplier leaves the check visible. Expand **Ranking score** to see the contributions; lower is better.
- **Optimize** runs from the draft alone and opens a replay. **Generate alternatives** also tries seeded starts. Select a result and choose **Replay optimization** to play, pause, step or scrub the actual sites and their ownership. The orange chart is raw solver loss, not the ranking score. The history shows each proposal round, rejection counts for room splits, accepted changes and scores. Choose **Use frame as draft** to resume editing from any frame, or **Use as draft** on a finished option.
- Set an entrance room, required door span, clear square size, furniture gap and walkway width. Click a room or select it under **Room rules** to edit its furniture, require a 1.5 m exterior segment (optionally facing south), or prohibit contact with another room. Expand **Plan checks** to see individual results. Editing the brief rechecks all previews without rerunning the floor-plan search.
- **Suggest set** restores a set based on the room name, icon and target area. Add or remove pieces (up to eight in each room), or use **Rearrange** to try another placement without moving any walls. **Zoom to room** shows the selected room and its clearances in more detail. The search considers wall angles, interior positions and companion placements such as chairs at a table, nightstands beside a bed, and display racks in rows.
- **Automatic placement** in Layouts and 3D can slide a group together to fit a missing piece, free space to pull out a chair or clear a more direct path between doors. For example, the bed and both nightstands can move along a wall to make room for a wardrobe. The same room, rules and rearrangement number give the same result.
- Bookcases, sofas, beds, desks and similar pieces can sit with their backs flush against a wall. Drag a back edge close to a parallel wall to snap it into place. The furniture gap still applies to the front, both sides and between pieces. Freestanding tables, loose chairs and islands keep the gap all around. Each door retains a 1 m deep landing. Missing pieces are flagged rather than drawn over each other.
- Toggle **Walkways** below the preview to see the routes found between usable doors. In rooms with at least two of them, the search tests connected paths of the configured width around furniture and rejects blocked arrangements where possible. It tries leaving out pieces if nothing fits around the route. Furniture and walkway failures affect the ranking of generated layouts.
- By default **Generate alternatives** tests the draft plus four seeded starts on a worker. Each starts with up to 140 optimizer steps. Two rounds propose transfers of neighboring sites and insertion of new sites along walls, with up to 20 relaxation steps per proposal. Locked generators stay fixed. The search rejects moves that increase a room's component count and scores the displayed geometry for connectivity, door spans, access, space, furniture, exposure, unwanted contacts, area error and wall length. The checks guide selection, not the analytic gradient. They are preferences, not guarantees.
- Up to three alternatives are ranked by quality and differences in room occupancy on a 12 × 12 sample grid. Select **Current** or **Draft** to compare against your starting layout. **Compare before site changes** appears for options with accepted moves and shows the same start after initial relaxation, not a separate reproduction of the paper. Use **Try next seed** for another set. A fixed seed, input and settings give the same search.

These are schematic checks. Entry access tests the requested connection graph from the entrance room. Walkways are a separate, local geometric search, not egress or accessibility certification. The limited placement and path samples can miss feasible solutions. Clear square estimates the largest axis-aligned square, not a minimum corridor width. Exterior contact does not simulate daylight. Furniture, routes and door marks are temporary overlays, not part of the saved project.

### Studies

Select a preview, then open **Studies**. **Edit layout** returns to its editable input. On the same preview, switching panels preserves controls. **Reset studies** clears these controls, shared changes and pins. **Study menu** lets you hide studies or **Customize names & order** within each group in this browser. **Save menu** commits those changes and clears the temporary edits and pins of newly hidden studies. **Cancel** keeps the original menu and session. Hiding a study does not turn off its Floor plan experiment.

- **Space → Multi-floor stairs** compares two to six levels. Use **+** to add a floor, then select an upper level and choose a repeat, an open floor or an alternative from Layouts. **Find shared position** searches all levels together. Click either plan to move the entire stair, or change its angle, flight width and floor-to-floor height. The dashed landing stays solid. **Exploded stack** shows the matching slab cuts; **Section** shows both flights between landings.
- The stair study starts without furniture. Turn on **Include furniture** to test a furnished fit. It checks each layout’s original partitions, door approaches and room routes, plus common fixed structures and reserved circulation. It does not use the Boundaries study’s material overrides. Red indicates a conflict, not a separate adjustment on one level. The bounded search can miss a valid position. This study does not save floors, change the 3D walkthrough or certify headroom, structure or egress.
- Use the same chart, speed menu and step controls to inspect **Spatial fields** (mean displacement of affected sites), **Curve optimization** (curvature variation after geometry checks), **Design evolution** (raw losses for two separate relaxation passes) and **Power diagrams** (matched Voronoi and power losses). Drag a chart to inspect the corresponding geometry. Spatial fields and evolution can copy their displayed sites into Layouts. Custom tangent trims are study-only.
- Analysis tools are not all optimizers. Try **Department Hall → Experimental → Studies → Boundaries → Open all**, reserve a loop in **Circulation**, then compare **Visibility** and **Visitor simulation**. Pin results before changing shared layers. These layers do not silently change the layout optimizer’s objective.

### Power diagrams

Open **Experimental → Studies → Geometry → Power diagrams**. This study extends the browser solver to weighted cells. A point belongs to the site with the smallest squared distance minus its power weight (m²). Raise the selected weight to expand a cell, or set all weights equal to recover ordinary Voronoi.

**Try it:** Open **Modern House** at its opening frame, select **Living Room** and set **Room target** to 50 m². Choose **Per room → Area-constrained Adam**, set **Solver settings → Iterations** to 100 and press **Optimize layout**. **Replay** the two runs, then use **Back to setup** and repeat with **Joint Adam**.

- **Area-constrained Adam** moves sites while a damped Newton solve fits the target areas at frame 0 and after each move. Implicit differentiation accounts for how the weights must change when sites move. The maximum relative group error must be at most `1e-8` for a frame to be accepted. The area coefficient is not a control for this tolerance.
- **Joint Adam** updates both site positions and power weights using analytic gradients. Room areas are soft targets, traded against wall length, connectivity and Lloyd regularity. The solver shortens steps or reduces weight differences to keep cells from disappearing.
- **Fixed-site balancing** changes only the weights. Use **One step**, **Balance areas** (up to 24 Newton steps, 0.001% relative tolerance) or **Undo balance**.

**Per room** shares one weight across the room’s sites. **Per site** gives every generator a weight; the two balancing modes divide the room target equally among its sites, while Joint Adam still scores the whole room. Changing a room target rescales the others. A lock fixes coordinates, not weights or boundaries.

Both Adam modes compare against ordinary Voronoi Adam from the same positions, targets and loss coefficients, without merging or wall finishing. Scrub the loss curves to compare matching iterations. **Overlay** draws ordinary walls in dashed magenta. **Show downhill directions** displays negative position gradients, not Adam steps. **Loss & derivatives** breaks down the power loss and shows the selected site's position gradient and the partial derivative for its weight group.

Gradients are local: adjacency changes can cause jumps. A weighted cell can exclude its own site or vanish, even when its room meets its area target. Check **Empty cells**, **Split rooms** and **Missing links** separately. You can explicitly copy a frame’s site positions and room targets to Layouts. Study weights are not transferred, so the draft uses ordinary Voronoi cells. **Apply layout** changes the editor geometry. The separate **Floor plan** switch enables the project’s own joint solver; it does not import this study’s weights or replay.

## Interactive paper guide

![The Loss functions chapter, with arrows on each site, the weighted loss and the room area formula](docs/images/learn.webp)

Choose **Learn** in any workspace or Help. Pick a chapter on the left (across the top on small screens), interact with the drawing and adjust the lesson controls. Choose **The paper** to read the reference without resetting the current example. **Return** or Escape restores the workspace you came from; **Floor plan**, **Doors** and **Experimental** switch workspaces directly. Editor playback pauses while learning. Link directly to `/#learn/methods` or `/#learn/loss`. Existing standalone `/guide/` bookmarks also work.

The seven chapters cover nearest sites, grouping cells, changing neighbors, explicit vs. implicit representations, the four loss functions, a gradient check and optimizer replay. Your first two chapters’ layout and chapter 5’s weights feed the replay in chapter 7. Each chapter pairs numbered equations with values from the diagram. In **Loss functions**, select a term to see its formula and weighted contribution. Expand **Check the derivative** in Gradients or **Inside one optimizer step** in Optimization for the finite-difference and Adam calculations. The equations use native MathML without an external typesetting service. The teaching examples and their worker are independent of the saved editor project.

The [Vite configuration](vite.config.ts) builds both the studio and the guide. Deploy the entire output directory, including `guide/index.html` and all hashed assets. No route rewrite or server is required beyond static hosting.

## Solver and limitations

The footprint is one simple polygon in metres (no holes). The implementation supports 2–12 rooms, up to 128 polygon vertices, 128 sites and 2,000 steps. Half-plane clipping produces exact polygonal cells. Signed moments give area, centroids and the integrated squared site distance. Supporting bisectors give analytic derivatives for moving walls, including intersections with the outer boundary. Opposing edges across a concavity are cancelled before measuring adjacency. Full coverage is enforced by construction; locked positions are fixed rather than penalized.

The four weights control proportional room-area error, smoothed Manhattan wall length, disconnected-component/missing-link attraction and Lloyd regularization. Adam updates the site positions with a tenfold learning-rate reduction after 60% of the iteration budget. This is a browser adaptation, not a byte-for-byte port of the Rust/Candle optimizer. The [reference samples](src/presets/samples.ts) retain the original outlines, ratios, requested connections and anchored entry concept, with rescaled coordinates, different initialization, normalized weights and a smaller site budget. The objective is nonconvex and can jump as the topology changes; arbitrary constraints may not all be achievable. These are schematic layouts, not construction or code-compliance drawings.

**Randomize** draws new sites, places one core cell per room so that linked rooms are close, and grows the rooms over neighboring cells. It then runs the solver on that start with the current settings, in a Web Worker, and draws again if a requested connection is missing or a room is split. The same seed, site count, plan and settings always give the same start. If no attempt satisfies everything (at most 12, fewer above 500 steps), the closest start is used and a message says so. Changing the settings afterwards can still change the outcome.

Optional site merging runs before the first update and every five iterations through the first 90% of a run. Each pass replaces disjoint pairs of nearby Voronoi neighbors in the same unlocked room with their midpoint, closest first. It skips obstructed pairs and rejects a batch if it splits a room or removes a satisfied link. The last 10% lets the remaining sites settle. This reduces redundant generators during optimization; it is independent of the **Wall finish** pass.

Finishing traces each shared partition from junction to junction and adjusts its position to preserve the optimized room areas. The fitter keeps the outer boundary unchanged and rejects fits that cross, lose satisfied links, or change an individual room area by more than 1.5%. The 90° style prefers orthogonal runs and can fall back to other angles. Nearest wall gives each partition the direction of the outer wall it touches or, for inner partitions, the one it is closest to on average. It tries straight walls and single corners one partition at a time, and leaves a free angle where turning a wall would cause a thin wedge, a narrow gap or extra bends. On an axis-aligned footprint it matches 90° whenever every partition can be made orthogonal. Mixed searches in the same way, but every wall can also follow the axes, and corners that are not square count against a layout. It then keeps the best of that result, 90° and Nearest wall by the same score. Angled and Curved skip snapping entirely. If simplification is unsafe the fitter retries with less smoothing, then keeps the original walls.

Curved rounds retained bends with tangent quadratic Béziers. The area correction includes the area removed by rounding. Both room fills and the shared stroke use the same SVG curves. Measurements, wall dragging, hit testing and the Experimental checks use a shared fine polygonal approximation. Doors may span multiple adjacent samples on a bend, but not a sharp return, a room junction or a disconnected contact. Already straight runs may stay straight. The loss chart and site overlay still describe the original optimization. JSON stores the generators, finish timing, style and smoothing so the layout can be rebuilt on load.

Interactive runs use a Web Worker with one outstanding batch. The UI retains coordinates, site ownership, and a scalar loss per step, plus Adam moments at the most advanced step. The short Modern House history is computed at startup. The number of optimization steps displayed per second is intentionally paced independently of solver throughput.

## Run and test

Use Node 22.16+ or Node 24 and npm.

```sh
git clone https://github.com/WvXY/VoronoiFP.git
cd VoronoiFP
npm ci
npm run dev
```

Open the address that Vite prints.

| Command                                      | Purpose                                                          |
| -------------------------------------------- | ---------------------------------------------------------------- |
| `npm run dev`                                | Start the development server                                     |
| `npm test`                                   | Run the tests                                                    |
| `npm run build`                              | Type-check and build into `dist/`                                |
| `npm run preview`                            | Serve the finished build locally                                 |
| `npm run sync:flowportals -- ../FlowPortals` | [Update the FlowPortals engine](src/doors/flowportals/README.md) |

`npm test` checks solver geometry, deterministic replay, project editing and storage, worker lifecycles, and experimental module behavior. `npm run build` type-checks the app and emits the static site, workers and lazy-loaded studies into `dist/`.

## Project structure

| Path                                                         | Contents                                                                |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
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

[CITATION.cff](CITATION.cff) has the same citation in a machine-readable form.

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
