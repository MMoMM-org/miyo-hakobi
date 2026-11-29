# Test Vault

Obsidian vault for developing `miyo-hakobi` against a live Obsidian app.

## Setup

1. On the macOS host, open this directory as a vault in Obsidian (**Open folder as vault** → select `test/Hakobi`). The directory name becomes the vault name in Obsidian's sidebar.
2. Trust the author when prompted — this enables community plugins.
3. Run the build from the repo root, in a shell in the container or on the host:
   ```bash
   npm run dev      # watch mode — rebuilds and redeploys on every change
   # or: npm run build   # one-shot
   ```
   esbuild **copies** the build (`main.js`, `styles.css`, a dev-stamped
   `manifest.json`) into `.obsidian/plugins/miyo-hakobi/` and drops a
   `.hotreload` marker there. There is no symlink step — Electron's plugin
   loader does not follow symlinked plugin files reliably, so real files are
   copied in. The deploy is skipped silently when this vault is missing.
4. Enable **Hot Reload** and **Hakobi** in **Settings → Community plugins** (first time only).
5. Leave `npm run dev` running. Each rebuild is copied in and Hot Reload
   reloads the plugin live — no manual disable/enable.

A shell on the macOS host needs its own `npm install` first: a
`node_modules/` installed inside the container only has the
`@esbuild/linux-*` binary.

## Two shells

- **Shell A** (container or host): `npm run dev` rebuilds into this vault, and Hot Reload reloads it in your own Obsidian.
- **Shell B** (macOS host only): `npm run build && npm run live:open [-- --empty|--keep]` opens a throw-away Obsidian with a temp profile and a temp copy of these fixtures; your real vaults are never touched. See [docs/live-testing.md](../../docs/live-testing.md).

## Fixtures and sample rules

```bash
npm run vault:seed              # (re)create fixtures and sample rules
npm run vault:seed -- --dry-run # list what would be written
npm run vault:seed -- --force   # overwrite existing fixture files too
```

Seeds, kept unless `--force` ("kept: <path>"):

- the export fixture notes (`200 Outbox/Outbox 1.md`, `Export Note.md`, `Tag Note.md`);
- `test/Hakobi-sources/import/` (sample files for the import rule) and `test/Hakobi-sources/export/` (export target), both gitignored;
- `.obsidian/plugins/miyo-hakobi/data.json` with sample rules (import, export folder, export tag, export note) using absolute paths into `test/Hakobi-sources/`. It is written **only when missing, even with `--force`**, so your own rules are never overwritten.

Rules are default-deny per device: the seed does not write `device.json`, so
enable each seeded rule once in **Settings → Hakobi** on this device.

## What's in here

- `.obsidian/plugins/hot-reload/` — [pjeby/hot-reload](https://github.com/pjeby/hot-reload) v0.3.0, committed so the vault is usable immediately.
- `.obsidian/plugins/miyo-hakobi/` — created by the build and the seed (gitignored). Hot Reload watches it via the `.hotreload` marker.
- `.obsidian/community-plugins.json` — enables Hot Reload and Hakobi on first open.
- `.gitignore` — keeps workspace state, the plugin's build output, `data.json`, `device.json` and the audit log out of git.
