# Why did the fitter leave out a piece?

A room can fit a table and still need the space for a walkway. [furnish](../src/layout/furniture.ts) reports these decisions separately:

- `pieces[i]` corresponds to `requested[i]`. A `null` slot means the fitter did not place that item. Keep the slot: [study fixture IDs](../src/experimental/studies/session.ts) use the room and the original index.
- `paths` is `[]` when fewer than two doors need connecting, a list of routes to the first door on success, or `null` when the search found no clear connection. A nonempty `pieces` array does not imply a route exists.

## Change one constraint at a time

Run from the repository root after [setup](../README.md#run-and-test). Two sites divide a rectangle into equal rooms. The left room has a 1 m door on each of its opposite short walls. `utensils` is the [catalog key](../src/layout/catalog.ts) for a dining table.

```sh
node --experimental-strip-types --input-type=module <<'JS'
import { rectangle } from './src/plans.ts'
import { defaults, evaluate } from './src/solver/optimize.ts'
import { facades, roomSpace } from './src/layout/space.ts'
import { furnish } from './src/layout/furniture.ts'

for (const [height, aisle] of [[4, 0.75], [1.6, 0.75], [4, 1.1]]) {
  const plan = {
    ...rectangle('Pair', 12, height, 2),
    owner: [0, 1],
    xy: [3, height / 2, 9, height / 2],
  }
  const scene = evaluate(plan, defaults)
  const outside = facades(plan, scene)[0]
  const space = roomSpace(plan, scene, 0, outside)
  const left = outside.find(edge => edge.a.x === 0 && edge.b.x === 0)
  const doors = [left, scene.walls[0]]
  const { pieces, paths } = furnish(space, ['utensils'], doors, 1, 0.1, aisle, 0)
  console.log(height, aisle, pieces[0]?.item ?? 'missing', paths?.length ?? 'blocked')
}
JS
```

| Room depth | Aisle  | Item and routes    | Interpretation                                                                                                         |
| ---------- | ------ | ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| 4 m        | 0.75 m | `utensils 1`       | Both the table and the route fit.                                                                                      |
| 1.6 m      | 0.75 m | `missing 1`        | Leaving out the table preserves the route.                                                                             |
| 4 m        | 1.1 m  | `utensils blocked` | Even an empty room fails: the aisle is wider than the doors. The fitter returns its best candidate with `paths: null`. |

Try `const doors = [left]` instead. All three cases now report **zero** routes, not `blocked`. This is why [assess](../src/layout/checks.ts) only adds a Walkways check for rooms with multiple usable openings.

## Trace a real plan

1. **Was the item requested?** Compare the room's `brief.rules[id].items` with [suggested](../src/layout/catalog.ts). Preserve their order and `variant` when reproducing a fit. Use the displayed scene, not a new evaluation if the walls have been finished. For shifted or curved doors, follow the `openingSpan()` calls in [assess](../src/layout/checks.ts) instead of centering a new landing on the full wall.
2. **Is the pose legal?** In [walkways.ts](../src/layout/walkways.ts), `fits()` checks the padded footprint against room edges, `overlap()` applies one shared gap between pieces, and `landing()` reserves space inside the door. A wall-backed item may touch a parallel wall face behind it. That exception does not apply to its sides. Use `offset()` in the piece's local axes; the back is at `-h / 2` on local y.
3. **Does the route need a detour?** Compare `routes(space, gates, [], aisle)` with the same call using the placed pieces. Here `gates` are landing boxes, not wall spans. The search checks full-width hops, not just a centerline. A direct approach is a preference; a detour can pass. A failed search is not proof that no geometric path exists.
4. **Was a legal pose missed?** [Beam search](../src/layout/furniture.ts) keeps several partial fits, including skipped items. If none route but the empty room does, it repacks one piece at a time. [Refinement](../src/layout/refineFurniture.ts) can slide companion groups and retry missing slots. A chair's pull-out zone is a preference, not a second collision box. [Manual moves](../src/experimental/layouts/manipulation.ts) validate the snapped pose without rerunning the automatic search.

The [fitter tests](../tests/furniture.test.mjs) include rotated rooms, concave cuts and full plans. The [preview tests](../tests/experimental-preview.test.mjs) cover rejected moves and changes to walkway penalties. If the reported placement is correct but a chair protrudes in 3D, check the [piece mesh](../src/house/furnish.ts) against its footprint in the [rendering tests](../tests/rendering.test.mjs).
