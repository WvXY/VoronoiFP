---
name: voronoifp-mesh
description: >-
  Use when changing VoronoiFP's 3D geometry or vertex format, or debugging missing faces, Blueprint seams,
  glass, materials, or differences between the live viewer, ray tracing and GLB export.
---

# Trace a 3D mesh change

1. Record the source workspace, displayed frame, section, furniture style, renderer badge and whether playback is running. Compare the same scene paused. A wrong doorway or walk collision starts in [buildHouse](../../../src/house/model.ts); a correct footprint with missing trim starts in [building](../../../src/house/building.ts) or its drawing helpers.
2. Reproduce the fault at the smallest boundary. Use the [slab example and consumer map](../../../docs/mesh.md) for triangle data, or build one house for a section-specific failure. If only the packed consumers disagree with software, compare `pack()` with the raw arrays before changing a shader.
3. Emit primitives through [mesh](../../../src/house/mesh.ts). For a new face case, check both triangle buffers and the solid-only attributes. Pair a collapsed triangle with a valid vertical one. For format changes, check every consumer in the guide, including the ray worker and GLB writer.
4. Add a regression assertion at the failing boundary: e.g. the outline mask, a material byte, depth behind a pane, or the exported vertex position. Run from the repository root:

   ```sh
   node --experimental-strip-types --test tests/rendering.test.mjs tests/rasterizer.test.mjs tests/raytrace.test.mjs tests/house-export.test.mjs
   ```

5. For changes visible in the viewer, compare the affected section in motion and paused, and check the affected export if applicable. Report the renderer actually observed separately from automated coverage; the driver tests include mocks.
