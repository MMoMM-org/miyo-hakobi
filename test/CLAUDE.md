# test/ — Test Area Rules

## Naming
- File: `<module>.test.ts` — mirror `src/` structure.
- Function/describe: `describe('<unit>', () => { it('<behaviour>', ...) })`.

## Coverage expectations
- All public interfaces must have tests.
- Happy path + at least one error path per function.

## Test data
- Use fixtures/factories, not hardcoded production-like data.
- Isolate: each test creates its own data; don't share mutable state.
- `__mocks__/obsidian.ts` ships factories (`createMockTFile`,
  `createMockCachedMetadata`); add more there rather than inline.

## Obsidian mock
- The mock fires real DOM events for `Setting` + UI primitives (Text, Toggle,
  Button, Dropdown). Tests can dispatch clicks/inputs against `inputEl`,
  `toggleEl`, `buttonEl`, `selectEl`.
- Reset between tests: `Notice._reset()` to clear notice instances.
- Lifecycle cleanup: assert plugin cleanup with `plugin._runCleanup()`.

## Test vault (`test/Hakobi/`)
- Open this folder as a vault in Obsidian (macOS host) for live manual testing.
- Every `npm run dev` / `npm run build` COPIES the plugin into
  `.obsidian/plugins/miyo-hakobi/` and keeps a `.hotreload` marker there;
  pjeby/hot-reload (preinstalled) reloads it. Never symlink.
- `npm run vault:seed [-- --dry-run|--force]` writes fixtures, sample
  import/export dirs (`test/Hakobi-sources/`, gitignored) and sample rules.
  `data.json` is only ever written when missing.
- Do NOT edit `.obsidian/` contents by hand; hot-reload manages them.
- Seed code lives in `test/devvault/` (not `test/live/`, whose config aliases
  the obsidian mock).

## Live tests
- See `docs/live-testing.md` for vault-backed test setup and `npm run live:open`.
- `live:open` (throw-away real Obsidian, macOS host only) lives in `test/obsidian/`;
  only its pure parts are unit-tested.
- `docs:screenshots` (same launcher, `test/obsidian/launch.ts`) retakes the
  docs' settings pictures in `assets/`; registry and snippets in
  `test/obsidian/docShots.ts`, docs vault in `test/obsidian/docsData.ts`.
- Live tests live under `test/live/` and run via `npm run test:live`.
