# Tools Memory

## Release (semantic-release)
- commit-analyzer + release-notes-generator use the `conventionalcommits` preset (needs `conventional-changelog-conventionalcommits` dev dep). The default `angular` preset ignores `type!:` headers, so the run reports success and cuts no release.
- `releaseRules: [{ breaking: true, release: "minor" }]` holds breaking changes at minor while Hakobi is 0.x. **Remove it at 1.0.0** so that `!` produces a major release again.
- `release.yml` has a guard step that fails the run if a feat/fix commit has landed since the last tag and no release was cut.
