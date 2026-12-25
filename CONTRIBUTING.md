# Contributing

Bug reports, fixes and new experiments are welcome.

## Report a bug

Open an [issue](https://github.com/WvXY/VoronoiFP/issues) with the steps, what you expected and what happened. Include your browser. For a problem with a particular layout, attach the file from **Export → Editable project**, which holds the plan and its settings. For 3D problems, include the renderer shown in the viewer's badge. Report vulnerabilities [privately](SECURITY.md) instead.

## Change the code

Use the Node version in `.node-version`. [Run and test](README.md#run-and-test) covers setup, and [ARCHITECTURE.md](ARCHITECTURE.md#where-to-make-a-change) shows where each part lives.

1. For a large change, open an issue first to agree on the approach.
2. Create a branch and keep the change to one subject. Add tests for solver, geometry or project format changes.
3. Before opening a pull request, run:

   ```sh
   npx prettier --write .
   npm test
   npm run build
   ```

4. Describe what changed and how you checked it. Add screenshots for visible changes.

- **Experiments:** a study is a self-contained folder. Follow [Add a study](src/experimental/studies/README.md#add-a-study).
- **Door optimizer:** the files in `src/doors/flowportals/` are synced from [FlowPortals](https://github.com/WvXY/FlowPortals). Change them there, not here.

Contributions are accepted under the [MIT License](LICENSE). Name the source and license of any code, image or font you did not make yourself.
