---
name: voronoifp-furniture
description: >-
  Use when adding a furniture item or changing VoronoiFP's automatic fit, companion poses, wall snapping,
  manual moves, door landings or required walkway clearance.
---

# Diagnose a furniture fit

1. Pin the displayed scene, room, ordered item list, usable openings, door width, clearance, aisle and variant. Use the [two-room example](../../../docs/furniture.md) to isolate the problem. Check `pieces` and `paths` separately before changing any weights.
2. Follow the failing stage:
   - Item never requested: check [catalog suggestions](../../../src/layout/catalog.ts) and the room's brief. For a new item, define its footprint and wall policy there, then draw it in [3D](../../../src/house/furnish.ts) within that rotated footprint.
   - No legal pose: compare the empty-room route with the furnished route. Check [fits, overlap and landing](../../../src/layout/walkways.ts) on the final pose, including after `snapBack()` for [manual moves](../../../src/experimental/layouts/manipulation.ts).
   - Legal pose missed or ranked poorly: inspect [candidate generation](../../../src/layout/furniture.ts) before [refinement](../../../src/layout/refineFurniture.ts). Keep companion offsets in the anchor's local axes, preserve the root group and use the seeded variant. Don't relax a required clearance to improve a score.
3. Add a small regression case to the [furniture tests](../../../tests/furniture.test.mjs) or [manual preview tests](../../../tests/experimental-preview.test.mjs). Repeat the same variant, include a rotated or tight room, and check the returned paths against `routes()` with the final non-null pieces. Keep missing slots in the returned result.
4. Run from the repository root:

   ```sh
   node --experimental-strip-types --test tests/furniture.test.mjs tests/experimental-preview.test.mjs tests/house.test.mjs tests/rendering.test.mjs
   ```

   Report what changed for the same inputs: missing items, remaining route failures and any effect on walking or visual footprints.
