# Editing Experimental → Studies

These are optional client-side prototypes, separate from the editor and its saved projects. See the [roadmap](../../../ROADMAP.md) for design questions and an example run.

## Hide, disable or delete

| Goal                       | Change                                                                                                                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Try a smaller menu         | **Experimental → Manage**. Uncheck studies or use **Hide all**. **Show all** brings installed studies back. The preference is local to the browser.                                                                          |
| Disable for everyone       | Edit `excluded` in [catalog.ts](catalog.ts), for example `['movement', 'curvature']`. Use `['*']` to remove the Studies navigation entirely. Exclusion hides modules; to omit the code from the build, delete their folders. |
| Rename, reorder or regroup | Change the rows in [catalog.ts](catalog.ts). Each is `[folder, title, group, description]`. Keep each group together.                                                                                                        |
| Remove a prototype         | Delete its folder, including its worker and `study.test.mjs` if present. No other source edit is required. You can also remove its catalog row and documentation link for tidiness.                                          |
| Bring one back             | Restore its folder and catalog row, remove it from `excluded`, then check it under **Manage**.                                                                                                                               |

Removing every study folder leaves the original Experimental layouts and furniture tools. The shared shell files at this directory level are not study folders. To remove the entire shell as well, return `layouts` directly from [Experimental.tsx](../Experimental.tsx), remove its `Studies` import, then remove this directory and the [study test loader](../../../tests/studies.test.mjs).

## Where to edit

- [Studies.tsx](Studies.tsx) discovers `./*/index.tsx` with Vite and lazy-loads the active panel. Its error boundary isolates render failures. No folder is imported by name in the host.
- [Stage.tsx](Stage.tsx) draws the common plan, furniture, walls, temporary layers, room selector, controls and pinnable metrics. [studies.css](studies.css) contains the scoped layout and control styles.
- [types.ts](types.ts) defines the interface. [session.ts](session.ts) builds room-pair barriers with door gaps, and applies temporary fixture positions. All coordinates are in metres. Positive y points down.
- Each prototype owns its controls, calculations, any worker and its tests. Do not import a sibling study. Use the shared types and neutral defaults even when another module is not present.

## Session rules

The source is the preview selected in **Layouts**, not an editable copy of the editor document. Treat `plan`, `scene`, `report`, `brief`, and `settings` as read-only. A transformed layout can be passed to `Stage` as `plan` and `scene`; this does not apply it back to the editor.

- `env.materials` stores room-pair overrides. `walls` exposes separate `blocksMotion` and `blocksSight` flags. A door gap is not a passable wall segment; it is omitted from the blocking geometry.
- `env.network` is a reserved spine or loop with a width. `env.obstacles` holds oriented boxes. `env.moved` holds furniture overrides by fixture ID. Call `update({ ... })` with replacements, not in-place mutations. If a new study owns a shared layer, add a neutral default and define its cleanup in `configure` in [Studies.tsx](Studies.tsx).
- Shared layers and pinned values are scoped to the current preview. Local controls reset when a study unmounts. **Reset studies** clears all shared layers and pinned results and remounts the active module. Hiding a contributor clears the corresponding layer; Circulation and Visibility share furniture moves. Leaving Experimental discards the session. Only menu visibility is saved, under the separate key `voronoifp.studies.hidden.v1`.

## Add a study

Create a folder, add a row in [catalog.ts](catalog.ts), and put the following in the new folder's `index.tsx`:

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

Use `onPoint` for map clicks, `underlay` for SVG below the walls, and `overlay` for SVG above the fixtures. Keep computations in pure TypeScript with explicit `.ts` imports. Use a module-local worker for expensive searches and terminate it on unmount. Metrics with text or number values can be pinned.

## Verify

Run `node --experimental-strip-types --test tests/studies.test.mjs` from the repository root. The loader discovers the tests next to each installed study; no test list needs updating. Run `npm test` and `npm run build` before shipping. A folder with missing imports is not the same as a removed folder: remove the whole folder, not only its model.
