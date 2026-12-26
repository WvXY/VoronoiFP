---
name: voronoifp-study
description: >-
  Use when adding, changing or removing a VoronoiFP Experimental study, sharing preview layers between
  studies, or connecting a study to a Floor plan experiment or live check.
---

# Work on an optional study

1. Separate a temporary Studies panel from an undoable Floor plan switch. A panel alone needs no project setting. Follow the [study guide](../../../src/experimental/studies/README.md) for the minimal files and examples. The folder is the stable ID; rename the display title in the manifest instead.
2. Keep the manifest data-only, the default panel export lazy and the calculations independent of React. Put `study.test.mjs` beside the model. Never import a sibling study: [discovery](../../../src/experimental/studies/registry.ts) must still work if that folder disappears.
3. Read the supplied preview without mutating it. Declare only the layers the panel writes, replace them via `update()` and test hiding the writer against [host state](../../../src/experimental/studies/host/state.ts). For a new layer, supply a neutral [session default](../../../src/experimental/studies/session.ts) and test with a synthetic writer.
4. Only for a project switch, match the folder ID in [experiment settings](../../../src/solver/experiments.ts) and the [app catalog](../../../src/app/experimentCatalog.ts). For `check`, export a pure `live.ts` function using the supplied [LiveFrame](../../../src/experimental/live/checks.ts); it must work without opening the panel. For `finish` or `solve`, implement the numerical effect in the solver without importing the panel. Removing a panel alone is not a request to remove saved IDs.
5. Run the loader from the repository root. It finds colocated tests and checks exclusion and removal without deleting folders:

   ```sh
   node --experimental-strip-types --test tests/studies.test.mjs tests/architecture.test.mjs
   ```

   For project integration, also check disabled defaults, save/reload and the effect on the displayed frame:

   ```sh
   node --experimental-strip-types --test tests/live-checks.test.mjs tests/editor-experiments.test.mjs
   ```

   Run `npm run build` to catch type errors and lazy import failures that the Node loader alone cannot detect.
