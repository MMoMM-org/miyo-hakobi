# Live testing

Hakobi has three ways to see the plugin outside the unit tests, plus a screenshot tool for the docs:

| What | Where | Real Obsidian? |
|------|-------|----------------|
| `npm run test:live` | `test/live/`: vault-backed E2E tests on real disk against the Obsidian mock | No |
| `npm run dev` + the dev vault `test/Hakobi/` | your own Obsidian, Hot Reload ([Development guide](development.md#test-vault)) | Yes, your profile |
| `npm run live:open` | a throw-away Obsidian with a temp profile and a temp vault (this page) | Yes, isolated |
| `npm run docs:screenshots` | the settings pictures of the user docs, taken in a throw-away Obsidian ([below](#npm-run-docsscreenshots)) | Yes, isolated |

## `npm run live:open`

Opens a real Obsidian for inspecting the plugin by hand, on a vault that exists only for this session. It is ported from obsidian-manabi's `live:open`.

What it does:

1. Creates a temp folder (`$TMPDIR/hakobi-live-*`) with:
   - `Hakobi/`: the vault. `.obsidian/community-plugins.json` enables only `miyo-hakobi`, `app.json` is empty, and the plugin files from `build/` (`main.js`, `manifest.json`, `styles.css`) are copied into `.obsidian/plugins/miyo-hakobi/`. Unless `--empty`, it also gets the same fixture notes and sample rules (`data.json`) as `npm run vault:seed` (`test/devvault/devVaultFiles.ts`).
   - `Hakobi-sources/import` and `Hakobi-sources/export`: the sample import source and export target. The sample rules point here, so nothing touches the repo.
   - `profile/`: an Electron profile whose `obsidian.json` lists only the temp vault, with app updates off.
2. Starts the Obsidian binary directly with `--user-data-dir=<profile>` and `--remote-debugging-port`. It never uses `open -a` or `obsidian://` URLs, which would reach your own Obsidian.
3. Connects over the Chrome DevTools Protocol (Node's built-in `WebSocket`), waits for the workspace layout, checks that the temp vault opened and that the version is at least the plugin's `minAppVersion` (and equals `OBSIDIAN_EXPECT_VERSION` when set), turns community plugins on (the per-vault trust flag plus a reload, like a trusted vault), and waits until Hakobi is loaded.
4. Prints the vault path, the sample dirs and the Obsidian log path, then waits until you quit Obsidian or press Ctrl-C.
5. On exit, Ctrl-C or SIGTERM it stops Obsidian and removes the temp folder. With `--keep`, only the profile is removed and the vault path is printed.

Your real Obsidian profile, vault list and vaults are never read or written. A running Obsidian keeps running: the single-instance lock is per profile.

The seeded rules are disabled on the new device, as in the dev vault (`device.json` is not seeded). Enable them in **Settings → Hakobi** to try them.

### Prerequisites

- **macOS host.** It does not run in the Docker container, on Linux or in CI: there it stops with `Obsidian not found at <bin>; run on the macOS host or set OBSIDIAN_BIN.`
- Obsidian installed (default `/Applications/Obsidian.app/Contents/MacOS/Obsidian`).
- Node 22 or newer.
- A host `npm install` once: a `node_modules/` installed in the container only has the `@esbuild/linux-*` binary.

### Run it

```bash
npm run build && npm run live:open              # fixtures and sample rules
npm run build && npm run live:open -- --empty   # an empty vault
npm run build && npm run live:open -- --keep    # keep the temp vault afterwards
npm run live:open -- --help
```

`live:open` does not build. Without `build/main.js` it stops and tells you to run `npm run build`.

### Environment

| Variable | Default | Meaning |
|----------|---------|---------|
| `OBSIDIAN_BIN` | `/Applications/Obsidian.app/Contents/MacOS/Obsidian` | The Obsidian executable |
| `OBSIDIAN_EXPECT_VERSION` | unset | Fail when Obsidian reports another version |
| `HAKOBI_PLUGIN_DIR` | `build/` | Folder with the plugin build to install (relative to the repo root) |
| `HAKOBI_LIVE` | unset | `0` disables `live:open` |

### Code

`scripts/live-open.ts` → `test/obsidian/openSession.ts` → `test/obsidian/launch.ts` (launch and cleanup, kept thin; shared with `docs:screenshots`). Arguments, config, the temp-folder plan, the profile registry, version check and cleanup are separate modules in `test/obsidian/` and unit-tested in `npm test`. The code lives outside `test/live/`, whose vitest config aliases the Obsidian mock.

## `npm run docs:screenshots`

Takes the settings pictures of the user docs (`assets/hakobi_*.png`, used by the README and [Configuration](configuration.md)) in a real Obsidian. It launches exactly like `live:open` (same prerequisites, environment and cleanup), but on a docs vault (`test/obsidian/docsData.ts`): realistic rules with placeholder paths under `/Users/you`, all enabled on the device except one, so a page shows "2 rules, 1 off". No picture shows your machine's paths. The pattern is ported from obsidian-manabi's `docs:screenshots`.

```bash
npm run build && npm run docs:screenshots                                   # all shots
npm run docs:screenshots -- --only hakobi_import_rule,hakobi_general_settings  # some
```

Per shot (registry in `test/obsidian/docShots.ts`): it closes dialogs, opens Hakobi's settings tab, opens the rules page and the rule's editor when the shot needs them, switches to the light theme, sets the window to 1200 px wide at 1x (taller when the content scrolls, up to 2000 px), hides the caret, tooltips, notices and the status bar, and captures the region: the whole settings dialog (main page), its content pane (rules pages) or the rule editor dialog. When the settings open in a window of their own, that window's CDP target is found by a mark and captured instead.

A failed shot is reported and its image is left untouched; the run exits with code 1. Review the new images with `git diff --stat assets/` and look at them before committing.
