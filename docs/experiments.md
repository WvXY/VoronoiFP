# Experiments and studies

[VoronoiFP](../README.md#documentation) · [Project switches](#try-experiments-in-floor-plan) · [Living Maze](#living-maze) · [Layouts](#edit-a-draft) · [Studies](#studies) · [Power diagrams](#power-diagrams)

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

![The Experimental workspace comparing the current plan with three generated options and their plan checks](images/experimental.webp)

[Experimental roadmap and demo](../ROADMAP.md) · [Edit or remove studies](../src/experimental/studies/README.md)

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
