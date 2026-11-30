# Tools Memory

## Test tooling gaps (found during #18, 2026-11-27)

- `npm run test:coverage` fails: `@vitest/coverage-v8` is not a devDependency.
  Coverage targets in plans can only be checked by inspection until it is added.
- `npx tsc -p tsconfig.test.json --noEmit` reports ~200 pre-existing errors
  (abstract mock classes, untyped `mock.calls[0][0]` casts, `_runCleanup` not on
  `Plugin`). Nothing runs it: `npm run build` checks `src/` only and vitest does
  not typecheck. Do not treat new errors there as a gate without a baseline.

## Dev vault (#34, adopted from obsidian-manabi)
- esbuild (`esbuild.config.mjs`) copies main.js/styles.css/dev-stamped manifest into `test/Hakobi/.obsidian/plugins/miyo-hakobi/` on every dev AND prod build when `test/Hakobi/.obsidian` exists (no env gate), and keeps a `.hotreload` marker (Hot Reload only watches folders with `.git`/`.hotreload`). Copy, never symlink. `stampDevManifest` lives in `esbuild.shared.mjs` (unit-tested).
- CI/release: `.obsidian` is committed so the deploy also runs there, but it writes gitignored files only; release assets are the explicit `build/*` list in `.releaserc.json`.
- `npm run vault:seed [-- --dry-run|--force]` (vite-node 3.2.4, code in `test/devvault/`): fixtures, `test/Hakobi-sources/{import,export}` (gitignored), sample rules in `data.json` only when missing. `device.json` not seeded; enable rules once per device.
- `npm run live:open [-- --empty|--keep]` (macOS host only, code in `test/obsidian/`, NOT `test/live/`): spawns the Obsidian binary with a temp `--user-data-dir` + temp vault (build/ copied in, devVaultFiles fixtures, rules into the temp root), CDP via Node's WebSocket, cleans up on exit/Ctrl-C. In the container it fails fast "Obsidian not found". docs/live-testing.md.
- Host caveat: `node_modules` installed in the container has only `@esbuild/linux-*`; a macOS host shell needs its own `npm install` before building there.

## Release (semantic-release)
- commit-analyzer + release-notes-generator use the `conventionalcommits` preset (needs `conventional-changelog-conventionalcommits` dev dep). The default `angular` preset ignores `type!:` headers, so the run reports success and cuts no release.
- `releaseRules: [{ breaking: true, release: "minor" }]` holds breaking changes at minor while Hakobi is 0.x. **Remove it at 1.0.0** so that `!` produces a major release again.
- `release.yml` has a guard step that fails the run if a feat/fix commit has landed since the last tag and no release was cut.

## Community scorecard
- The community.obsidian.md scorecard lints without resolving `@types/node`, so Node globals and `node:*` imports are `any` there (`no-unsafe-*` warnings that local lint never shows). Reproduce: add `"types": []` to `tsconfig.json` temporarily and run `npx eslint src`; restore afterwards. Fix pattern: a local typed facade (`NodeFs.ts` `FsPromises`) or a module-scoped `declare const` (`PathSafe.ts`); `globalThis` casts trip `obsidianmd/no-global-this`.
