# FlowPortals browser engine

The TypeScript modules here and the [CDT module, notice and MPL 2.0 license](../../../public/flowportals/) come from the same [pinned commit](REVISION) of [WvXY/FlowPortals](https://github.com/WvXY/FlowPortals/tree/main/web). Change the engine upstream, not in this directory. See [upstream build instructions](https://github.com/WvXY/FlowPortals/blob/main/docs/cloudflare.md#maintaining-the-browser-engine) for rebuilding CDT. Commit the resulting Wasm and matching notices in FlowPortals when upgrading it.

[Sync FlowPortals](../../../.github/workflows/sync-flowportals.yml) checks `main` every four hours (UTC, minute 23). **Actions → Sync FlowPortals → Run workflow** on VoronoiFP `main` also runs the tests and build when already current. No personal token or upstream workflow is needed for this public source. The workflow must be on the default branch. VoronoiFP must allow GitHub Actions to create pull requests under **Settings → Actions → General → Workflow permissions**. Leave default token access read-only; only the isolated PR job requests write permissions.

A changed bundle is tested on a read-only runner. After success a clean runner re-reads that exact revision and opens or refreshes one PR from `automation/flowportals`. Reserve this branch for the bot. Scheduled checks skip the same bundle even if its PR was closed; use a manual run to retry. If tests or the production build fail, inspect the Actions log and update the upstream code or the VoronoiFP adapter as appropriate. An older open PR still represents its own tested revision. Nothing merges automatically.

The [sync script](../../../scripts/sync-flowportals.mjs) explicitly selects seven TypeScript modules and three assets. Changes limited to Python, Studio, examples, or deployment files are ignored. If a new browser dependency is added, review and extend the file list. VoronoiFP owns the worker, adapter and UI one directory up.

For a local update, start with a clean working tree and a checkout of the desired FlowPortals commit. From the VoronoiFP root run:

```sh
npm run sync:flowportals -- ../FlowPortals
npm test
npm run build
```

Only committed files from the checkout's `HEAD` are read. No network access is needed by the sync script.
