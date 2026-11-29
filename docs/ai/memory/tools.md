# Tools Memory

## Test tooling gaps (found during #18, 2026-11-27)

- `npm run test:coverage` fails: `@vitest/coverage-v8` is not a devDependency.
  Coverage targets in plans can only be checked by inspection until it is added.
- `npx tsc -p tsconfig.test.json --noEmit` reports ~200 pre-existing errors
  (abstract mock classes, untyped `mock.calls[0][0]` casts, `_runCleanup` not on
  `Plugin`). Nothing runs it: `npm run build` checks `src/` only and vitest does
  not typecheck. Do not treat new errors there as a gate without a baseline.

## Release (semantic-release)
- commit-analyzer + release-notes-generator use the `conventionalcommits` preset (needs `conventional-changelog-conventionalcommits` dev dep). The default `angular` preset ignores `type!:` headers, so the run reports success and cuts no release.
- `releaseRules: [{ breaking: true, release: "minor" }]` holds breaking changes at minor while Hakobi is 0.x. **Remove it at 1.0.0** so that `!` produces a major release again.
- `release.yml` has a guard step that fails the run if a feat/fix commit has landed since the last tag and no release was cut.
