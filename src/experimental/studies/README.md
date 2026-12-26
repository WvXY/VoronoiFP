# Editing Experimental → Studies

Each study owns its metadata, panel, calculations and tests. Study panels remain optional. The built-in **Floor plan** switches are separate from these browser visibility settings. They are saved per project. The numerical solver never imports a study panel. For a new project integration, declare the ID, effect and controls in the [experiment settings](../../solver/experiments.ts) and add its explanation, icon and control labels to the [app catalog](../../app/experimentCatalog.ts). For analysis-only features, put the measurement in the study’s own `live.ts` using the [worker contract](../live/checks.ts). A panel without a project integration remains available in Studies. See the [roadmap](../../../ROADMAP.md) for examples and the [architecture guide](../../../ARCHITECTURE.md) for the wider application.

## Hide, edit or remove

| Goal                 | Action                                                                                                                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Try a smaller menu   | Use **Experimental → Study menu**. Switch off a study or choose **Hide all**, then **Save menu**. **Show all** restores installed studies. This preference is local to the browser.                                   |
| Disable for everyone | Set `excluded` in [catalog.ts](catalog.ts) to folder names such as `['movement', 'curvature']`, or `['*']` to hide the whole Studies workspace. Exclusion hides panels; delete a folder to omit its code from builds. |
| Rename or reorder    | Edit the study's own `manifest.ts`. Change `title`, `group`, `order` or `description`. Lower order numbers come first within a group. [catalog.ts](catalog.ts) sets group order; new groups follow automatically.     |
| Remove a study       | Delete its entire folder, including its tests and worker if present. No host or catalog edit is required. Restore the folder to bring it back. Update any roadmap links separately.                                   |

**Keep the shared files and the `host/` and `stage/` directories.** A feature folder is identified by its `manifest.ts` and `index.tsx`. Without any feature folders, Experimental continues to show layouts and furniture without study navigation. The folder name is the stable ID for browser preferences. Change the display title rather than renaming the folder unless you want a new ID.

## Add a study

Create a directory, for example `room-area/`, next to [boundaries](boundaries/). Add these two files. No central registration edit is needed.

**`room-area/manifest.ts`** — data only; do not import the solver, UI or worker here.

```ts
import type { StudyManifest } from '../types.ts'

export default {
  title: 'Room area',
  group: 'Space',
  order: 15,
  description: 'Inspect the selected room’s area.',
} satisfies StudyManifest
```

**`room-area/index.tsx`** — the default export receives [StudyProps](types.ts).

```tsx
import { Stage } from '../Stage.tsx'
import type { StudyProps } from '../types.ts'

export default function RoomArea(s: StudyProps) {
  return (
    <Stage data={s} roomPicker metrics={[['Area', `${s.scene.areas[s.room].toFixed(1)} m²`]]}>
      <p>Select a room on the map or from the list.</p>
    </Stage>
  )
}
```

For calculations, add a pure `model.ts` and a colocated `study.test.mjs`. Use explicit `.ts` and `.tsx` extensions. Expensive jobs can use a local `worker.ts` and the [shared worker hook](../../shared/useWorkerTask.ts). See [evolution](evolution/index.tsx) for a working example.

## Show optimization progress

For iterative studies, show what changed and why, not just the final map. Record step zero and real updates, keep the seed and tunable inputs visible, and use the [shared controls](stage/IterationControls.tsx) to synchronize the chart, drawing and metrics:

```tsx
const run = useIterations(frames.length - 1)
const frame = frames[run.index] // supply this step's geometry to Stage
// Inside Stage:
<IterationControls
  run={run}
  label="Relaxation"
  primary={{ label: 'Loss', values: frames.map((f) => f.loss) }}
/>
```

Add `secondary` for a comparable series in the same units. Use `null` for missing measurements, not zero. Distinguish different objectives or passes, as in [Design evolution](evolution/index.tsx). Use [TracePlot](../../shared/ui/TracePlot.tsx) alone for scalar-only histories with no recorded geometry. For streaming jobs, call `useIterations(total, { available, delay })` with the last received index and playback interval in milliseconds. Call `run.start()` when launching the worker and pass `live` to the controls. Pause and seek affect playback only. Keep trial, accepted and best states distinct; never substitute interpolated geometry for measured steps. See [Power diagrams](power/useOptimization.ts).

## Shared layers

Treat the source `plan`, `scene`, `report`, `settings` and `brief` as read-only. Pass an alternative plan or scene to `Stage` for preview. For an explicit user action you can send an ordinary plan with the same rooms and footprint to `s.editLayout?.(plan)`. This branches a draft in Layouts, never directly in the editor. Explain which layers or specialized geometry cannot transfer. Use [IterationControls](stage/IterationControls.tsx) to replay recorded frames or deterministic iteration prefixes.

Reading a layer requires no declaration. To change existing layers, include `writes: ['network', 'moved']` in the manifest, for example, and call `s.update({ network: nextNetwork })`. Only declared keys are applied. Always replace values instead of mutating them. Hiding a study resets its declared layers and clears its pinned results. If two studies write the same layer, hiding either clears that shared layer.

| Layer       | Meaning                                                                                                  | Example writer                                       |
| ----------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `materials` | Room-pair overrides. `s.walls` exposes separate flags for sight and movement and omits usable door gaps. | [Boundaries](boundaries/manifest.ts)                 |
| `network`   | Reserved spine or loop with a width in metres.                                                           | [Circulation](circulation/manifest.ts)               |
| `obstacles` | Fixed oriented boxes.                                                                                    | [Structures](structures/manifest.ts)                 |
| `moved`     | Furniture overrides by stable fixture ID within a preview.                                               | [Visibility](visibility/manifest.ts) and Circulation |

A new shared layer requires a type in [Environment](types.ts) and a neutral value in [emptyEnvironment](session.ts). No study-specific cleanup branch is needed. Do not import sibling studies. Assume any other feature may be absent.

## Host responsibilities

- [registry.ts](registry.ts) joins eagerly loaded manifests with lazy panel loaders. [Studies.tsx](Studies.tsx) handles navigation. [StudySlot](host/StudySlot.tsx) isolates render failures and suspends hidden panels. The rest of the [host](host/) owns preferences, scoped state and layer cleanup.
- [Stage.tsx](Stage.tsx) composes controls and metrics with [StudyCanvas](stage/StudyCanvas.tsx) and [Layers](stage/Layers.tsx). Use `onPoint` for map clicks, `underlay` for SVG below walls, and `overlay` for SVG above fixtures. Coordinates are metres; positive y points down.
- For synchronized views use `comparison={{scene, overlay, referenceTitle, currentTitle}}` on `Stage`. Both views share the same camera. `onPoint(point, reference)` distinguishes the reference map from the current one. A drawing needs only cells, walls and optional finished faces, not artificial gradients or a loss.
- React Activity preserves local controls of visited studies on one preview, suspending effects when hidden. Workers must support cancellation and resuming or clearing busy indicators. **Reset studies** clears local settings, shared edits and pins. Leaving Experimental discards the session. Visibility, display names and within-group order are browser preferences, separate from project data. Use **Study menu → Customize names & order → Save menu** to change the menu without editing a manifest. Hiding only clears a study’s temporary state when the menu changes are saved.

Run `node --experimental-strip-types --test tests/studies.test.mjs` from the root. The loader finds local tests automatically and checks discovery, isolation and layer cleanup. Before shipping, run `npm test` and `npm run build`.
