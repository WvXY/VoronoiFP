# Contributing

Bug reports, fixes and new experiments are welcome.

## Report a bug

Open an [issue](https://github.com/WvXY/VoronoiFP/issues) with the steps, what you expected and what happened. Include your browser. For a problem with a particular layout, attach the file from **Export → Editable project**, which holds the plan and its settings. For 3D problems, include the renderer shown in the viewer's badge. Report vulnerabilities [privately](SECURITY.md) instead.

## Change the code

Use the [pinned Node version](.node-version) and `npm ci`. [Run and test](README.md#run-and-test) covers setup, [the development guide](docs/development.md) explains configuration, fast test loops and release checks, and [the architecture map](ARCHITECTURE.md#where-to-make-a-change) shows where each part lives.

1. For a large change, open an issue first to agree on the approach.
2. Create a branch and keep the change to one subject. Add tests for solver, geometry or project format changes.
3. Before opening a pull request, run:

   ```sh
   npm run check
   ```

4. If formatting fails, use `npm run format` or run Prettier on the affected files only, review the diff and rerun the check. Update [the guides](README.md#documentation) when changing a default, a file format or a workflow.
5. Describe what changed and how you checked it. Add screenshots for visible changes.

The **door optimizer** in `src/doors/flowportals/` is synced from [FlowPortals](https://github.com/WvXY/FlowPortals). Change those files there, not here.

## Contributor guides

The guides work without an agent. The optional workspace skills pair each guide with a checklist and focused tests.

- [Debug a 3D mesh](docs/mesh.md) — trace a triangular slab from faces to packed vertices. [Mesh skill](.agents/skills/voronoifp-mesh/SKILL.md)
- [Diagnose a furniture fit](docs/furniture.md) — distinguish a missing piece from a blocked walkway. [Furniture skill](.agents/skills/voronoifp-furniture/SKILL.md)
- [Add a study](src/experimental/studies/README.md#add-a-study) — build a removable panel and decide whether it needs a Floor plan switch. [Study skill](.agents/skills/voronoifp-study/SKILL.md)

## License

Contributions are accepted under the [MIT License](LICENSE). Name the source and license of any code, image or font you did not make yourself.
