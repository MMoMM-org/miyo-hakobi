# Development Guide

For audience and architecture overview, see [How it works](how-it-works.md). For installing the plugin as an end user, see [Installation](installation.md).

## Setup

```bash
git clone https://github.com/MMoMM-org/miyo-hakobi.git
cd miyo-hakobi
git config core.hooksPath .githooks
npm install
```

The `git config core.hooksPath` line wires the repo's pre-commit hook (which blocks direct commits to `main`).

## Build

```bash
npm run build        # tsc strict typecheck + esbuild production bundle
npm run dev          # esbuild watch mode for live development
```

`npm run build` produces the release files in `build/` (`main.js`, `manifest.json`, `styles.css`); `npm run dev` writes `main.js` at the repo root and watches `src/`.

Both also **copy** the plugin into the test vault (`test/Hakobi/.obsidian/plugins/miyo-hakobi/`, with a dev-stamped `manifest.json` and a `.hotreload` marker) whenever `test/Hakobi/.obsidian` exists. See [Test vault](#test-vault). The deployed files are gitignored, so this is harmless in CI and in the release workflow.

## Test

```bash
npm test             # vitest unit tests (one shot)
npm run test:watch   # vitest watch mode
npm run test:coverage # vitest with v8 coverage
```

`npm run test:coverage` — v8 coverage via `@vitest/coverage-v8` (dev-only, pinned to the vitest version).

Tests use vitest + jsdom + a custom Obsidian mock at `test/__mocks__/obsidian.ts`. The mock fires real DOM events for `Setting`, `Toggle`, `Button`, and `Dropdown` so tests dispatch real clicks and inputs against `inputEl`, `toggleEl`, `buttonEl`, `selectEl`.

Lifecycle cleanup is testable via the mock's `Plugin._runCleanup()` — simulates Obsidian invoking every `register*()` callback on unload. Asserting `_cleanupFns` is empty after `_runCleanup()` proves no listeners or intervals were left orphaned.

## Lint

```bash
npm run lint         # eslint with eslint-plugin-obsidianmd rules + stylelint on styles.css + dev-tooling type-check
npm run lint:css     # stylelint only (CSS browser-compat check)
```

The dev tooling (`scripts/`, `test/devvault/`, `test/obsidian/`, `test/build/`, `esbuild.shared.mjs`) is not linted by eslint; `npm run lint` and `npm run typecheck` type-check it with `tsconfig.devtools.json` instead.

The lint config enforces Obsidian-plugin best practices (DOM-listener registration through `registerDomEvent`, prefer `createEl` over `innerHTML`, no direct `document` access where Workspace API exists).

`npm run lint` also runs **stylelint** with `stylelint-no-unsupported-browser-features` against `styles.css`, scoped to the `browserslist` target (`chrome 124` — Obsidian's Electron 30 / Chromium runtime for `minAppVersion` 1.6.6). This reproduces the Obsidian community-plugin submission bot's CSS browser-compat check locally — e.g. `text-decoration` with a style value (`underline wavy`) is flagged as only partially supported; use `border-bottom` for underline-style cues instead. Catching it here avoids a round-trip through the directory reviewer.

## Test vault

`test/Hakobi/` is a real Obsidian vault for live manual testing. Open it as a vault on the macOS host, trust it, and enable **Hot Reload** and **Hakobi** once. Then run `npm run dev` in a shell (container or host): every rebuild is copied into `.obsidian/plugins/miyo-hakobi/` and hot-reloaded. Files are copied, never symlinked.

```bash
npm run vault:seed              # fixture notes, sample import source / export target, sample rules
npm run vault:seed -- --dry-run # write nothing, list the plan
npm run vault:seed -- --force   # also overwrite existing fixture files
```

`vault:seed` writes the sample import source and export target to `test/Hakobi-sources/` (gitignored) and sample rules to the plugin's `data.json`, **only when that file is missing** (even with `--force`). Enable the seeded rules once per device in Hakobi's settings; `device.json` is not seeded.

A macOS host shell needs its own `npm install`: `node_modules` installed in the container only contains `@esbuild/linux-*`.

See `test/Hakobi/README.md` for the full walkthrough.

## TDD discipline

The repo follows a strict TDD loop, enforced via `src/CLAUDE.md`:

1. **RED** — write a failing test first. No implementation before a failing test exists.
2. **GREEN** — minimal code to make the test pass. Nothing more.
3. **REFACTOR** — clean up only after GREEN. Run tests again.

Tests mirror the `src/` directory structure: `src/foo/Bar.ts` → `test/foo/Bar.test.ts`.

## Architecture rules

For the full architectural model, see [How it works](how-it-works.md). The short version of the rules every change must respect:

- **Layered, downward-only deps.** No upward imports. (`fs/` cannot import `vault/`; `vault/` cannot import `audit/`; etc.)
- **Domain layer is pure.** No `obsidian` import. No `node:fs`. The validator and sanitization run in plain TypeScript, testable without either runtime.
- **`main.ts` is thin.** Lifecycle wiring only. Logic lives in dedicated modules.
- **DOM listeners go through `plugin.registerDomEvent`.** Not raw `addEventListener`. Obsidian removes them on unload.
- **Audit-log writer enforces the field allowlist at compile time.** Add a field to the allowlist *and* the type before you can use it.
- **No runtime `<style>` injection.** `styles.css` is bundled and Obsidian loads it.
- **Avoid `innerHTML` / `outerHTML`.** Prefer `createEl` / `createDiv` / `createSpan` / `MarkdownRenderer.render`.

## Branching

`main` is protected by a pre-commit hook (`.githooks/pre-commit`) and a Claude-tool hook (`block-main-edits.sh`). Always branch:

```bash
git checkout -b feat/<short-description>      # for features
git checkout -b fix/<short-description>       # for fixes
git checkout -b docs/<short-description>      # for doc-only changes
git checkout -b refactor/<short-description>  # for refactors
```

The block-main-edits hook denies `Write`/`Edit` on `main` for any file that isn't gitignored. To override for legitimate main work (rare), relaunch your editor with `CLAUDE_ALLOW_MAIN_EDITS=1`.

## Commit conventions

Conventional commits — `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`. Release notes are generated from commit history.

CLAUDE.md additionally requires:

- Commit after every completed task.
- Limit each change to one feature or one fix.
- Push to remote at least every 10 commits.

## Live testing

Use the [test vault](#test-vault) for any UX / live-DOM / cross-platform checks before merging. For a clean, throw-away Obsidian (temp profile, temp vault, the build from `build/`) on the macOS host, run `npm run build && npm run live:open`; see [Live testing](live-testing.md).

## Releases

Hakobi follows the same release flow as the rest of the MiYo family: conventional commits → semver → `versions.json` + `manifest.json` bump → tag → GitHub Release with `main.js` + `manifest.json` + `styles.css` attached.

The `version-bump` script (when wired) drives the version files in lockstep. Until v1.0.0 ships, this repo is in pre-release; expect breaking changes.

## Where to file things

- **Bugs / feature requests:** [GitHub Issues](https://github.com/MMoMM-org/miyo-hakobi/issues).
- **Security issues:** email `marcus@mmomm.org`. Do not open a public issue.
- **Architectural drift / new ADR:** Hakobi-local ADRs live under `docs/XDD/specs/` if at all.
