# Three hands-on tutorials

[VoronoiFP](../README.md#documentation) · [Floor plan handbook](editor.md) · [Settings reference](settings.md)

Use the [hosted editor](https://wxy.one/) or [start a local copy](../README.md#run-and-test). If you already have a plan open, use **Export → Editable project** before loading an example. Opening a plan changes what the browser autosaves.

## 1. Move one wall with the solver

**Goal:** see how a target changes a wall, then replay the result without solving again.

1. Open the plan name in the header. Under **Example plans**, select **Studio Flat**. You can also download [studio-flat.json](../examples/studio-flat.json) and use **Open project JSON**.
2. In **Rooms**, compare **Current** with **Target**. The footprint is 7 × 4 m. The studio starts at 16.4 m² and the bathroom at 11.6 m². Their targets are 20 and 8 m². With **Difference** selected, expect −3.6 and +3.6 m².
3. In **Layers**, turn on **Site points** and **Voronoi cells**. Each room has one point. Press **Space** or click **Optimize**. Watch the shared wall move toward the bathroom.
4. At iteration 100, switch back to **Current**. With the example settings, expect about **19.8 and 8.2 m²**. The rooms still cover 28 m². The target is an objective, not a hard constraint.
5. Drag the iteration slider to 0 and press **Space**. Replay uses the recorded frames. Pause at an intermediate step and drag the shared wall. This edit starts a new run at 0; **Undo** returns to the previous timeline.

**Compare finishes:** open **Parameters → Wall finish** and alternate **Off** and **On pause** on one paused frame. The finish affects the drawn partitions, not the optimization history. For more visible bends, repeat with **Curved Pavilion**.

**If your numbers differ:** reopen Studio Flat rather than rewinding an edited run. The example uses 100 steps, not the editor default of 250. Check [the settings table](settings.md#floor-plan-parameters).

## 2. Inspect a door before applying it

**Goal:** distinguish an inspected trial from a saved result. Start at the end of tutorial 1, with the original Studio Flat example at step 100.

1. Choose **Doors**. Leave the suggested entrance and door width in place. Look for one interior door between the rooms and one exterior entrance. If the starting layout is invalid, return to **Floor plan** and check that the rooms share a sufficiently long wall and have a connection.
2. Choose **Heatmap**, open **Layers** and turn on **Walking routes**. For a short trial, choose **MCMC**, set **Iterations** to 20 and leave the other values unchanged. Click **Optimize doors**.
3. Pause playback and inspect different trials. The worker can continue calculating while the playhead is paused. A trial can be rejected. The best score so far should never increase; a better placement is not guaranteed.
4. Choose **Compare best plan** when available. Select **Original**, enter **3D** and choose **Cutaway**. Return to **Doors**; the comparison should still be available. Inspect **Optimized** the same way.
5. Choose **Apply optimized plan**. This commits the validated best openings, not an arbitrary trial. Use **Export → Editable project**, then the plan name → **Open project JSON**. Check the rooms and openings. The search trace and replay history are not in the file.

To keep a record of the trials, download **Trace CSV** before applying. To make a still, use **3D → Export & render → Render image → Render PNG**. Start with [Standard quality](settings.md#ray-traced-images) if using ray tracing.

## 3. Build a plan from coordinates

**Goal:** turn one L-shaped outline into an editable project and check the units before optimizing.

1. Open the plan name → **New plan**. Choose **House**, then **Import → Use example coordinates**. Alternatively, use **Choose boundary file** with [house-boundary.csv](../examples/house-boundary.csv).
2. Set **Source units** to metres and leave **Fit width** empty. Check for **six corners, 14 m × 10 m and 125 m²**. The missing corner is 5 m × 3 m. If the dimensions are wrong, check units before changing rooms.
3. Continue to **Rooms & graph**. Try **Chain** for a connected set of requests. Edit a target, then choose **Fit areas**. The targets together should cover the footprint. A requested connection does not guarantee a shared wall.
4. Continue to **Preview**. Note the site count and random seed. Change just the seed, then restore it. The same inputs should give the same starting arrangement. Choose **Create plan** to inspect step 0 before running.
5. Save a named copy with **Ctrl/⌘+S**. Export **Coordinates (.csv)** if you want to reuse only the footprint. Export **Editable project (.json)** if you want to keep the rooms, sites, links and solver settings too.

**Next:** [keyboard shortcuts](editor.md#keyboard-shortcuts) · [compare layouts without editing the plan](experiments.md#edit-a-draft) · [learn why moving a site changes a wall](https://wxy.one/#learn/sites)
