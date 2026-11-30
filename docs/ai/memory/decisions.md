# Decisions Memory

## Settings UI: declarative tab (spec 003, supersedes manual subtabs)

Hakobi uses an Obsidian 1.13 declarative settings tab (amended ADR-10, 2026-11-29):

- Header row (brand, from `manifest.json`, not searchable) -> four top-level number rows (IO timeout s, audit retention days, max log size MB, stability check s).
- Group "Rules": pages "Import rules" / "Export rules", each a list of rule rows (per-device toggle, Edit / Run now / Run dry-run). Add opens `RuleEditorModal`; delete goes through `ConfirmModal`. Page value reads "N rules, K off".
- Group "Audit log" (Show / Purge; viewing is delegated to the OS default app, no in-tab viewer) and group "Developer" (debug logging).
- Custom render blocks must not return the `Setting` (crashes page switching in 1.13). Sidebar icon is the ferry SVG; status bar 運 opens the tab.

**Why:** the host renders and searches definitions, so no bespoke subtab/re-render code; a modal fits the large rule forms better than inline expand. Replaces the earlier "mirror miyo-kado: manual subtabs + inline expand" pattern.

**Source of truth:** Kokoro ADR for Kado's settings UI; see ADR-10 in `docs/XDD/specs/001-v0-1/solution.md` and `docs/XDD/specs/003-declarative-settings/solution.md`.
