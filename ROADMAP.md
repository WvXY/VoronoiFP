# VoronoiFP experimental roadmap

**Question to explore:** Can a floor plan improve how people move through a building and what they see, while still meeting room, furniture and area requirements?

The original 11 **first experiments** and a whole-plan power diagram study are available as optional prototypes under **Experimental → Studies**. A check mark means the initial test can be tried, not that the full research problem has been solved. These are not claims from the Pacific Graphics 2024 paper. The numbers retain the original suggested priority.

## Try, edit or remove

- To try a feature on the actual solver, turn on **Floor plan** in a study or open [Floor plan → Parameters → Experiments](docs/experiments.md#try-experiments-in-floor-plan). These per-project switches are off by default. Analysis checks measure sampled frames; only controls labeled **Optimization & finish** affect the run or the fitted walls.

- Start in [Layouts](docs/experiments.md#experimental-workspace-not-part-of-the-2024-paper). Drag rooms, partitions, sites or furniture. Use **Customize → Use settings → Optimize** for an animated run. Scrub to an intermediate frame and choose **Use frame as draft** to branch from it.
- Choose a preview and open **Studies**. Click the study map to interact, drag to pan, and use **Edit layout** to change its input. Spatial fields, Curve optimization and Design evolution have step controls. Analysis overlays are not additional optimizer terms.
- Choose the **3D** tab from Floor plan, Doors or a Layouts preview to [walk through the model](docs/doors-and-3d.md#explore-in-3d). Try changing the furniture or entrance in Layouts and reopening the walkthrough. Study-only overlays are not part of the model.
- Use **Study menu** to hide prototypes or **Customize names & order** to change the list, then **Save menu** to keep these preferences in this browser. Edit a study’s own `manifest.ts` to change the defaults. For a project-wide switch, change `excluded` in [catalog.ts](src/experimental/studies/catalog.ts). You can also add or remove a study folder without editing the host. See the [module guide](src/experimental/studies/README.md).
- **Pin results for comparison** keeps the displayed values for that study and preview, not a saved plan. Keep the same input settings when comparing. Material changes, reserved routes, structures and moved furniture are shared between compatible studies. Local controls are retained between panels for the same preview. **Reset studies** clears controls, shared changes and pins. Returning to Floor plan discards the Experimental session; visiting 3D preserves it.

## Recommended next demo: Department Hall

Open **Plan menu → Department Hall** ([editable example](examples/department-hall.json)). This 5,164 m² plan has 12 zones around a central gallery. Start with the same footprint, room targets and furniture list. Change one feature at a time.

- [x] **P1 · Open and virtual boundaries** — Let a shared edge be solid, glass, open or a zoning line. Later add half-height and furniture-defined partitions. Track movement and visibility separately. **First test:** switching a solid wall to glass should reveal the next department without making it walkable. Opening it should allow crossing without a door. Neither change should alter zone areas. [Open Boundaries source](src/experimental/studies/boundaries/index.tsx)
- [x] **P3 · Generate circulation networks** — Let users sketch a spine or loop, reserve its width, and arrange departments and racks around it. Later try radial, branching, grid and organic networks. **First test:** compare a central spine with a loop using reachable destinations, minimum clear width, walking distance and floor area used by circulation. [Open Circulation source](src/experimental/studies/circulation/index.tsx)
- [x] **P4 · Visibility and privacy** — Place an observer on the plan and draw the region visible from that point. Combine viewpoints along a route into an exposure heatmap. **First test:** move one rack and measure the change in visible display frontage. Check that solid walls block sight and glass does not. [Open Visibility source](src/experimental/studies/visibility/index.tsx)
- [x] **P7 · Pedestrian simulation** — Give visitors entrances, destinations and dwell times. Show paths, queues and congestion. **First test:** replay the same seeded visitors on both networks. Compare median trip length, peak crowd density, waiting time and display exposure. Treat this as a design comparison, not an evacuation model. [Open Visitor simulation source](src/experimental/studies/movement/index.tsx)

**End-to-end experiment:** Keep a baseline with solid partitions. Compare it with open zones, then add a circulation loop, then orient racks toward visitor flow. Show the resulting travel distance and product exposure side by side rather than hiding the trade-off in a single score.

### Reproduce a comparison

1. Open **Visitor simulation**, choose **Direct**, and pin the result. Use mixed destinations, seed 42, 32 visitors and 4 s dwell throughout.
2. Choose **Boundaries → Open all**. Return to **Visitor simulation** and select **Direct** again. The old doors are no longer the only crossing points.
3. In **Circulation**, choose **Loop**, set 3 m width, **Auto fit**, then **Reserve loop**. Check **Visibility → Route heat** and the **Shared** guide in **Visitor simulation**.
4. Use **Circulation → Align nearby racks** and repeat the measurements. A reserved network is an overlay; it does not subtract corridor area from room targets.

One local run on the supplied plan (all 32 visitors routed):

| Case                          | Median walk | Mean time seeing a nearby rack | Mean visible rack frontage along the loop |
| ----------------------------- | ----------: | -----------------------------: | ----------------------------------------: |
| Solid partitions, direct      |     60.88 m |                          9.1 s |                                         — |
| Open zones, direct            |     39.08 m |                          8.0 s |                                         — |
| Open zones, shared loop       |     39.08 m |                          8.8 s |                                   60.82 m |
| Same loop, 21 racks realigned |     39.08 m |                         10.0 s |                                   57.86 m |

The last two measures answer different questions. Visitor simulation counts time with a clear sightline to a rack center within 4 m. Visibility samples frontage along the reserved route, regardless of which paths visitors take. In this example exposure time rose even though visible frontage fell. The simulation uses a discrete grid, single-file queues and a single stop per visitor. It is not an evacuation or safety analysis.

## Other directions to revisit

### Interactive design

- [x] **P2 · Attractor and repulsor fields** — Paint preferred areas, avoid zones or directional arrows. **First test:** pull a café toward the facade while keeping its service area away from the main entrance. Measure displacement, lost connections and area error. [Open Spatial fields source](src/experimental/studies/fields/index.tsx)
- [x] **P8 · Evolutionary design exploration** — Pick favorite alternatives and preserve selected qualities across generations. **First test:** retain one plan’s circulation loop and another’s room adjacency preferences. Plot the results by openness and curvature, and check whether the candidates differ in more than site positions. [Open Design evolution source](src/experimental/studies/evolution/index.tsx)

### Functional constraints

- [x] **P5 · Structural obstacles** — Add fixed columns, cores, shafts and existing walls. **First test:** place an 8 m column grid in Department Hall. Compare furniture conflicts, blocked routes and how many columns can be incorporated into partitions. [Open Fixed structures source](src/experimental/studies/structures/index.tsx)
- [x] **P6 · Furniture activity envelopes** — Model the space needed to use furniture, not just its footprint: wardrobe doors, pulled-out chairs, standing areas and browsing aisles. **First test:** open a wardrobe and pull out a desk chair in a compact bedroom. Distinguish permanent collisions from spaces that can be shared at different times. [Open Activity space source](src/experimental/studies/envelopes/index.tsx)

### Longer-term research

- [x] **P9 · Differentiable curved walls** — Optimize shared Bézier control points and tangents instead of only rounding walls afterward. **First test:** compare against the current curved finish at equal room-area tolerance. Measure curvature variation, minimum radius, usable straight door spans and runtime. [Open Curve optimization source](src/experimental/studies/curvature/index.tsx)
- [x] **P10 · Hierarchical Voronoi layouts** — Solve the building, departments and individual display zones at different scales, passing area and doorway constraints between levels. **First test:** subdivide one department while preserving its entrances and neighboring zones. Compare solve time and constraint violations with a flat layout. [Open Nested layouts source](src/experimental/studies/hierarchy/index.tsx)
- [x] **P11 · Transformable layouts** — Optimize several uses of the same space with movable furniture and partitions. **First test:** switch a classroom into an event venue while keeping fixed infrastructure and access routes. Count moved items and total movement distance. [Open Change of use source](src/experimental/studies/transform/index.tsx)

- [x] **Multi-floor stair alignment** — Compare two to six layout previews in one coordinate system. A shared U-stair reserves both flights and the half-landing; every upper slab has the same cutout. **First test:** add a third floor, choose another partition layout, and place a wall through the stair on only one level. Find a new position that works for all three. [Open Multi-floor stairs source](src/experimental/studies/floors/index.tsx)

### Weighted partitions

- [x] **P12 · Power diagrams** — Compare raw Voronoi and power cells at fixed site positions. Adjust room or site weights and use a damped Newton solve to fit target areas. **First test:** on a 10 × 6 m rectangle with sites (2, 3) and (8, 3), a weight difference of 24 m² moves the wall from x = 5 to x = 7, changing 30/30 m² to 42/18 m². [Open Power diagrams source](src/experimental/studies/power/index.tsx)
- [x] **P12 · Differentiable optimization** — Compare ordinary Voronoi Adam with joint position/weight updates and with Adam differentiated through an area-balancing solve. Replay loss, room errors, empty cells and missing links. [Gradient checks](src/experimental/studies/power/gradient.test.mjs) compare analytic derivatives with finite differences, including rebalancing after position changes. [Try the 50 m² Living Room example](docs/experiments.md#power-diagrams)

## Prototype limits and next steps

- **Boundaries** changes all segments shared by a pair of rooms together. Half-height and furniture-defined partitions remain future work. **Circulation** generates spines and loops, not a full multi-branch corridor solver.
- **Spatial fields** moves marked, unlocked sites on a copy. The café test uses the site nearest the entrance as a service-area proxy. **Design evolution** inherits room assignments along route samples, not guaranteed pedestrian access.
- **Fixed structures** checks for conflicts; it does not evaluate structural loads. **Activity space** models projected operating areas and two time slots, not continuous motion. **Change of use** searches for paired classroom/event arrangements; the arrows show displacement, not carry paths.
- **Curve optimization** adjusts existing tangent trims by analytic gradient descent, not the entire Voronoi topology. **Nested layouts** compares a two-stage subdivision with a flat solve inside one room. Door splits and target misses are reported, not guaranteed away.

## Review notes

When revisiting an idea, record the plan, seed, settings, baseline and one measurable outcome. Keep unsuccessful runs as well as successful examples.

| Idea                | Decision: try, defer or drop | Result or open question                                                   |
| ------------------- | ---------------------------- | ------------------------------------------------------------------------- |
| P1 · Boundary types |                              | Should furniture be allowed to straddle a virtual boundary?               |
| P3 · Circulation    |                              | Should a corridor consume its own floor area or overlap open departments? |
| P4 · Visibility     |                              | Should the first demo measure visible floor area or display frontage?     |
| P7 · Movement       |                              | Which visitor scenarios would make a fair comparison?                     |
