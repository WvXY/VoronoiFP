# Developing VoronoiFP

[Documentation](../README.md#documentation) · [Architecture map](../ARCHITECTURE.md#where-to-make-a-change) · [Contributing](../CONTRIBUTING.md)

## First run

Use the version in [.node-version](../.node-version) to match CI, or Node 24 with npm. Run these commands at the repository root:

```sh
node --version
npm ci
npm run dev
```

Use the URL Vite prints. `/` starts the editor. `/guide/` is a second HTML entry that works without restoring an editor project. Neither requires an API key, database, external model, `.env` file or backend. Project data is local to a browser origin, so the development and preview servers may have different saved plans.

## Configuration

| File                                                                                                   | Responsibility                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [package.json](../package.json), [lockfile](../package-lock.json)                                      | Scripts, supported Node versions and exact dependencies. Use `npm ci` for a clean install.                                                                           |
| [tsconfig.json](../tsconfig.json)                                                                      | Strict, no emit. Use erasable TypeScript and explicit `.ts` imports so Node can execute model tests without a separate compiler. Vite handles JSX and asset imports. |
| [vite.config.ts](../vite.config.ts)                                                                    | Editor and guide HTML entries; ES module workers for lazy study adapters. Keep worker URLs statically visible to Vite.                                               |
| [.editorconfig](../.editorconfig), [Prettier](../.prettierrc), [exclusions](../.prettierignore)        | Two spaces, LF and the repository's formatting conventions. Do not reformat synced modules or generated files.                                                       |
| [CI](../.github/workflows/ci.yml)                                                                      | Clean install, formatting, tests, type checking and production build.                                                                                                |
| [Cache headers](../public/_headers), [entry recovery](../public/startup.js), [404](../public/404.html) | Revalidate HTML and bootstrap code, cache hashed assets, and return a real missing-file response instead of the app shell.                                           |

For browser settings rather than build options, see [preferences and project JSON](settings.md). Add a new solver setting to the numerical model and import validator, not to a deployment-specific environment variable.

## A fast change loop

1. Find the owner in the [module map](../ARCHITECTURE.md). Keep geometry in `solver` or `layout`, not in a React panel. Workspace modules must not import the app shell. A shared type must not require loading a workspace at runtime.
2. Reproduce with a small input. For an editor problem, keep the project JSON and note the visible frame. The [Studio Flat tutorial](tutorials.md#1-move-one-wall-with-the-solver) makes a useful control. For a 3D issue also note the renderer badge, layer and whether playback was running.
3. Add a regression at the smallest boundary. Model tests import TypeScript directly. UI tests use Vite's `runnerImport` and React server rendering for JSX and assets. See [preference tests](../tests/preferences.test.mjs) and [playback tests](../tests/playback-run.test.mjs). A markup test does not exercise browser events, a GPU or downloads.
4. Run a focused test, then `npm run check` before submitting. If formatting fails, format just the edited paths with `npx prettier --write <paths>` or use `npm run format` for the whole repository. Review the resulting diff.

```sh
# Editor, browser settings, worker lifecycle and imports
node --experimental-strip-types --test tests/preferences.test.mjs tests/playback-run.test.mjs tests/architecture.test.mjs

# Model or project changes
node --experimental-strip-types --test tests/optimizer.test.mjs tests/project-files.test.mjs tests/studio.test.mjs

# Validate local documentation links and tutorial checkpoints
node --experimental-strip-types --test tests/documentation.test.mjs

# Fast type feedback without writing a bundle
npm run typecheck

# Full CI sequence; produces dist/ on success
npm run check
```

`npm test` also discovers study tests through [the study loader](../tests/studies.test.mjs). Do not edit the [synced door optimizer](../src/doors/flowportals/README.md) locally. For feature-specific walkthroughs see [a removable study](../src/experimental/studies/README.md#add-a-study), [a missing mesh face](mesh.md) or [a blocked furniture fit](furniture.md).

## Benchmark the solver and 3D view

Run `npm run bench` on an idle machine. The [benchmark](../scripts/benchmark.mjs) replays Modern House to frame 64 and times each stage separately, using the preceding stage's output. Compare medians on the same machine and Node version, and check that the piece, triangle and light counts match. The CPU and ray previews use a constant floor texel without a material atlas. These are not browser frame rates: the benchmark excludes canvas painting, GPU work and worker transfers.

## Preview and release checks

Run `npm run build` if you haven't just run the full check. Then `npm run preview` serves the built files. Use the printed address, not `file://`.

- Open both `/` and `/guide/#loss`. Open **Learn** from the editor, change chapters and press Escape. The editor should retain its layout and selection.
- Load Studio Flat. Under **Preferences**, select 2× and turn off looping. Enter **3D** from Floor plan and check that playback stops at the end. Leaving the viewer should pause the same timeline.
- Opt into **Remember layers** in Floor plan, hide the grid, and reload. Doors should have its own layer settings. Turning memory off should restore the ordinary defaults on the next visit. Reset theme and playback after the test.
- Open **Doors** and check for a starting score. If the triangulator fails, confirm that the matching [CDT binary](../public/flowportals/cdt.wasm) was included in the deployment. Visit **Experimental** and open a study to check lazy chunks.
- Export an editable project, reopen it and confirm the layout. Check GLB and PNG downloads separately when changing the viewer. If a deployment happened while editing, save a project before choosing **Reload**.

Deploy the complete output, including the guide, workers, hashed assets, notices and Wasm. See [Cloudflare Pages](../README.md#cloudflare-pages). The two HTML entries and root-relative asset URLs assume the site is served at the origin root.
