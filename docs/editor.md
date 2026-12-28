# Floor plan handbook

[VoronoiFP](../README.md#documentation) · [Tutorials](tutorials.md) · [Examples](#example-plans) · [Save](#save-and-export) · [Shortcuts](#keyboard-shortcuts) · [Settings](settings.md)

## Start from a new boundary

![The New plan dialog on its second step, with a graph of five linked rooms beside their target areas](images/new-plan.webp)

Open the plan name → **New plan**. Changes in the setup dialog do not replace the editor plan until you create the new one. Cancel or press Escape to discard the draft. After creating the plan, Undo returns to the previous document.

1. **Boundary** — Choose **House**, **Apartment**, **Office**, **Shop**, **Hospital** or **Department store**. Each starts with a suggested size, rooms, target proportions and connections. Start with a rectangle, reuse the current outline, or choose **Draw** or **Import**. Check the width, depth and area before continuing. **Edit corners on grid** also works for imported shapes.
2. **Rooms & graph** — Choose 2–12 rooms. Change each icon, color, name and target area. Click two graph nodes to toggle a requested shared wall; select **Star**, **Chain** or **Clear** for a different starting graph. **Fit areas** rescales targets proportionally to the footprint, which also happens on creation. You can reuse the current room list and graph with fresh, unlocked sites.
3. **Preview** — The worker arranges sites according to the graph and area targets. Compare seeds, inspect missing connections, and adjust the site count, iterations, learning rate, wall finish and objective weights. **Create plan** starts paused at iteration 0; **Create & optimize** runs the normal editor optimizer from the displayed layout. Connections are goals, not guarantees.

### Drawing and file formats

- **Draw**: click or tap corners in sequence, then click the first corner or **Close outline**. Enter precise X and Y values instead if needed. Drag a corner, click a closed edge to insert a point, or select a corner to update or remove it. Shift-drag to pan, use the zoom and fit buttons, or hold Alt to bypass snapping.
- **Import**: upload or paste one polygon (up to 500 KB). Try the [125 m² example](../examples/house-boundary.csv). CSV or plain text takes one `x,y` or `x y` pair per line with an optional `x,y` header. JSON accepts an array like `[[0,0],[12,0],[12,8],[0,8]]`, an `outline` of points, or an editable project's outline. Local, planar GeoJSON Polygon coordinates are supported; geographic coordinates are not reprojected.
- SVG accepts a VoronoiFP drawing or a single untransformed rectangle, polygon, closed polyline or straight path (`M`, `L`, `H`, `V`, `Z`). Use **Fit width** to calibrate arbitrary drawing units. Curved paths, multiple outlines and holes are not supported.
- Coordinates increase rightward and downward. Input defaults to metres; JSON can specify `units` as `m`, `cm`, `mm` or `ft`. A width override scales both axes, and **Move to the origin** subtracts the minimum X and Y. Either winding and an optional repeated closing vertex are accepted. Use 3–128 corners, at least 5 cm per edge, no crossings and more than 1 m² of area.

## Working with plans

### Example plans

![Duck with an office in its beak, Crescent Library with a curved promenade, and Lotus Conservatory with five gardens around a rotunda](images/example-plans.webp)

Open the plan name → **Example plans**. Start with **Studio Flat** to see what one wall does, or jump to **Duck** for a nine-room house inside the 100-point outline from the [paper](../README.md#reference) and teaser. Each example adds rooms and sites. You can also download the linked projects and use **Open project JSON**.

| Example                                                   | Rooms | Try this                                                                                             |
| --------------------------------------------------------- | ----: | ---------------------------------------------------------------------------------------------------- |
| [Studio Flat](../examples/studio-flat.json)               |     2 | Press **Space** and watch the wall move toward the studio’s 20 m² target.                            |
| [Corner Shop](../examples/corner-shop.json)               |     3 | Press **S** and move one of the two sites that form the sales floor.                                 |
| [Small Office](../examples/small-office.json)             |     4 | Trace both paths from reception to the meeting room in **Connections**.                              |
| City Apartment                                            |     5 | Change the bedroom target and optimize with the entry sites locked.                                  |
| Curved Pavilion                                           |     6 | Compare **90°** and **Nearest wall** along the rounded outline.                                      |
| Modern House                                              |     7 | Rewind from step 64, then replay the full 250-step run.                                              |
| [Hospital Wing](../examples/hospital-wing.json)           |     8 | Open **Doors** and follow the routes from reception along the central corridor.                      |
| [Duck](../examples/duck.json)                             |     9 | Press **S** and move one of the two office sites in the beak. Watch the wall with the dining room.   |
| [Crescent Library](../examples/crescent-library.json)     |    10 | Change the promenade’s target area and see how the reading rooms adapt along the arc.                |
| [Lotus Conservatory](../examples/lotus-conservatory.json) |    11 | In **Doors**, compare the route around the five gardens with a shortcut through the rotunda.         |
| [Department Hall](../examples/department-hall.json)       |    12 | Compare **Curved**, **Angled** and **90°** partitions around the gallery on the same 5,164 m² floor. |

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

Open the plan name → **Preferences** for theme, shared playback speed and the initial 3D loop setting. Use **Layers → Remember layers** to keep your Floor plan choices between visits. Doors has its own switch. See [what is saved where](settings.md#what-survives-a-reload).
