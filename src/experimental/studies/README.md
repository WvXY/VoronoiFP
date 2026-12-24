# Editing Experimental → Studies

Each study owns its metadata, panel, calculations and tests. The editor and project format do not depend on any study. See the [roadmap](../../../ROADMAP.md) for examples and the [architecture guide](../../../ARCHITECTURE.md) for the wider application.

## Hide, edit or remove

| Goal                 | Action                                                                                                                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Try a smaller menu   | Use **Experimental → Manage**. Uncheck a study or choose **Hide all**. **Show all** restores installed studies. This preference is local to the browser.                                                              |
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

## Shared layers

Treat the source `plan`, `scene`, `report`, `settings` and `brief` as read-only. You can pass an alternative plan or scene to `Stage` for preview. This never applies it to the editor.

Reading a layer requires no declaration. To change existing layers, include `writes: ['network', 'moved']` in the manifest, for example, and call `s.update({ network: nextNetwork })`. Only declared keys are applied. Always replace values instead of mutating them. Hiding a study resets its declared layers and clears its pinned results. If two studies write the same layer, hiding either clears that shared layer.

| Layer       | Meaning                                                                                                  | Example writer                                       |
| ----------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `materials` | Room-pair overrides. `s.walls` exposes separate flags for sight and movement and omits usable door gaps. | [Boundaries](boundaries/manifest.ts)                 |
| `network`   | Reserved spine or loop with a width in metres.                                                           | [Circulation](circulation/manifest.ts)               |
| `obstacles` | Fixed oriented boxes.                                                                                    | [Structures](structures/manifest.ts)                 |
| `moved`     | Furniture overrides by stable fixture ID within a preview.                                               | [Visibility](visibility/manifest.ts) and Circulation |

A new shared layer requires a type in [Environment](types.ts) and a neutral value in [emptyEnvironment](session.ts). No study-specific cleanup branch is needed. Do not import sibling studies. Assume any other feature may be absent.

## Host responsibilities

- [registry.ts](registry.ts) joins eagerly loaded manifests with lazy panel loaders. [Studies.tsx](Studies.tsx) handles navigation and render failures. [host](host/) owns preferences, scoped state and layer cleanup.
- [Stage.tsx](Stage.tsx) composes controls and metrics with [StudyCanvas](stage/StudyCanvas.tsx) and [Layers](stage/Layers.tsx). Use `onPoint` for map clicks, `underlay` for SVG below walls, and `overlay` for SVG above fixtures. Coordinates are metres; positive y points down.
- For synchronized views use `comparison={{scene, overlay, referenceTitle, currentTitle}}` on `Stage`. Both views share the same camera. `onPoint(point, reference)` distinguishes the reference map from the current one. A drawing needs only cells, walls and optional finished faces, not artificial gradients or a loss.
- Local controls reset on unmount. Shared edits and pinned results are scoped to one preview. **Reset studies** clears them and restarts the active panel. Leaving Experimental discards the session. Only visibility is persisted, separately from project data.

Run `node --experimental-strip-types --test tests/studies.test.mjs` from the root. The loader finds local tests automatically and checks discovery, isolation and layer cleanup. Before shipping, run `npm test` and `npm run build`.
