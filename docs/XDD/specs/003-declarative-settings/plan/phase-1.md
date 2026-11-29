---
title: "Phase 1: Foundations"
status: in_progress
version: "1.0"
phase: 1
---

# Phase 1: Foundations

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Constraints; CON-3, CON-6]`
- `[ref: SDD/Building Block View/Directory Map]`
- `[ref: SDD/Building Block View/Interface Specifications/Data Storage Changes]`
- `[ref: SDD/Building Block View/Interface Specifications/Application Data Models]` (ControlKey table)
- `[ref: SDD/Architecture Decisions; ADR-2, ADR-7, ADR-8, ADR-9]`

**Key Decisions**:
- ADR-9: `obsidian` devDependency 1.14.4 (exact), peer `>=1.13.1`, `minAppVersion` 1.13.1.
- ADR-8: the declarative renderer mock is ported from in-house Manabi and extended for Hakobi's needs (pages, lists, render cleanup, `update`, `refreshDomState`).
- ADR-2: the key table is pure; validation returns a message string for invalid values.
- ADR-7: monochrome `currentColor` SVG ferry glyph, 100×100 viewBox.

**Dependencies**:
- T1.1 first: it brings in the declarative types. T1.2 to T1.6 depend only on T1.1 and touch disjoint files, so they can run in parallel.
- The existing settings code stays in place and working throughout this phase. Nothing is deleted yet.

---

## Tasks

This phase builds the leaf modules and the test infrastructure that the model and builders in Phase 2 depend on. No user-visible change.

- [x] **T1.1 Obsidian types and minimum version** `[activity: build-platform]`

  1. Prime: `package.json` (`peerDependencies.obsidian`), `manifest.json`, `versions.json`, `version-bump.mjs` `[ref: SDD/Architecture Decisions; ADR-9]` `[ref: SDD/Deployment View]`
  2. Test:
     - Extend `test/spec/compliance.test.ts`, or add `test/build/manifest.test.ts`: `manifest.minAppVersion === "1.13.1"`; `devDependencies.obsidian === "1.14.4"`; `peerDependencies.obsidian === ">=1.13.1"`.
     - A type-level smoke check that `SettingDefinitionItem` is importable from `obsidian` (it compiles under `npm run build`).
  3. Implement:
     - `npm i -D -E obsidian@1.14.4`; set the peer range and `minAppVersion`.
     - Do not hand-edit `versions.json`; the release script writes it.
  4. Validate: `npm run build` and `npm test` pass on the existing code; lint unchanged (1 known warning).
  5. Success:
     - The declarative types resolve from `obsidian`. `[ref: SDD/ADR-9]`
     - The release will not be offered to Obsidian < 1.13.1. `[ref: PRD/F9]`

- [ ] **T1.2 Declarative renderer mock and settings harness** `[activity: test-strategy]` `[parallel: true]`

  1. Prime:
     - Manabi `test/__mocks__/obsidian/settings.ts` and `test/ui/settings/harness.ts` (in-house).
     - `test/__mocks__/obsidian.ts`: the `PluginSettingTab` (L366-377) and `Setting` (L242-292) mocks.
     - `obsidian.d.ts` `SettingTab` / `SettingDefinition*`.
     - `[ref: SDD/Architecture Decisions; ADR-8]` `[ref: SDD/Implementation Examples/Test Examples as Interface Documentation]`
  2. Test (`test/__mocks__/settingsRenderer.test.ts`, NEW; proves the mock behaves like the documented host):
     - Rendering: top-level rows, groups with headings, pages listed as entries with `displayValue`, lists with `emptyState`, an `addItem` button and per-item delete. The `data-setting-name` attribute is set on every row.
     - Render rows: the callback receives a `Setting`. A returned cleanup runs before the next render, on page navigation and on `hide()`. A non-function, non-undefined return throws, mirroring CON-5.
     - Controls: `number`/`toggle` controls read through `tab.getControlValue(key)`; changing them calls `validate`, and only on success `tab.setControlValue(key, v)`; a validation message is shown in the row's error element.
     - Navigation: `openPage(name)` and `back()`.
     - `tab.update()` rebuilds from `getSettingDefinitions()`; `refreshDomState()` re-applies `visible`/`disabled`.
     - Search helper: `searchIndex()` returns `{name, aliases}` for items where `searchable !== false`.
  3. Implement:
     - Add `test/__mocks__/obsidianSettings.ts` (renderer), re-exported from `test/__mocks__/obsidian.ts`.
     - Give `PluginSettingTab` `icon`, `getSettingDefinitions`, `getControlValue`, `setControlValue`, `update`, `refreshDomState`.
     - Add `addIcon` (records calls), `ExtraButtonComponent` (`setIcon`, `setTooltip`, `onClick`, `extraSettingsEl`), `Setting.addExtraButton`, `Setting.settingEl.empty`, `SettingGroup`, and the `Modal` base (`open`/`close`/`onOpen`/`onClose`, `contentEl`, `titleEl`).
     - Add `test/settings/harness.ts`: `openTab(tab)`, `row(name)`, `openPage`, `back`, `typeNumber`, `errorText`, `clickAdd`, `clickDelete(name)`, `flush()`.
  4. Validate: the mock self-tests pass; the existing 897 tests still pass, since the additions are backward compatible.
  5. Success:
     - The tests can drive pages, lists, render rows, cleanup and refresh like Obsidian 1.13. `[ref: SDD/ADR-8]`
     - A wrong render return value fails tests. `[ref: SDD/CON-5]`

- [ ] **T1.3 Synchronous store read accessors** `[activity: data-architecture]` `[parallel: true]`

  1. Prime: `src/persistence/RuleStore.ts`, `src/persistence/DeviceStore.ts` `[ref: SDD/Building Block View/Interface Specifications/Data Storage Changes]`
  2. Test (`test/persistence/RuleStore.test.ts`, `DeviceStore.test.ts`, extend):
     - `list()` returns the cached rules after `load()`, `add`, `update`, `remove` and `loadGlobalSettings`, and an empty array before load. The result is read-only: mutating the result does not change the store.
     - `enablementSnapshot()` returns a copy of the map; a missing `device.json` returns `{}`; mutating the copy doesn't change the store.
     - Failure case: a corrupt `device.json` re-initialises and returns `{}` (existing behaviour preserved).
  3. Implement: the additive methods only. No change to the persisted shape.
  4. Validate: the persistence tests pass; the data files are byte-identical to before for the same operations.
  5. Success:
     - The model can read rules and enablement synchronously after loading. `[ref: SDD/ADR-1]`
     - No data migration. `[ref: PRD/F8]`

- [ ] **T1.4 Control key table** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Building Block View/Interface Specifications/Application Data Models; ControlKey]`, `[ref: SDD/Implementation Examples/Example: Unit-converting control]`, `GeneralSubtab.ts` L181-221 (current units).
  2. Test (`test/settings/controlValues.test.ts`, NEW):
     - For each key: `toDisplay` of the defaults gives 10 / 90 / 10 / 2 / false. `fromDisplay` writes ms and bytes and leaves every other field untouched.
     - `validate` accepts 1 and 3600; it rejects 0, -1, 1.5, NaN and Infinity with a non-empty message.
     - `debugLogging` has no validator.
  3. Implement: `src/settings/controlValues.ts` exporting `CONTROL_KEYS`, `ControlKeyName`, and `isControlKey(key)`.
  4. Validate: 100% line coverage of the module; lint clean.
  5. Success:
     - The displayed units match today. `[ref: PRD/F4]`
     - Invalid values are rejected with a message. `[ref: PRD/F4]`

- [ ] **T1.5 Hakobi icon** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `[ref: SDD/Architecture Decisions; ADR-7]`; `obsidian.d.ts` `addIcon` (npm:1312), `SettingTab.icon`.
  2. Test (`test/settings/icon.test.ts`, NEW):
     - `HAKOBI_ICON_SVG` is a complete `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">…</svg>` element. The d.ts 1.14.4 `addIcon` example passes a full SVG, so follow it, and confirm in the dev vault that the glyph renders at sidebar size.
     - It uses only `currentColor` (no hard-coded colours) and has no `<script>` or event attributes.
     - `registerHakobiIcon()` calls `addIcon(HAKOBI_ICON_ID, HAKOBI_ICON_SVG)` exactly once.
  3. Implement: `src/settings/icon.ts` with `HAKOBI_ICON_ID = "miyo-hakobi"` and a hand-authored ferry-on-a-wave glyph (stroke-based, 100×100).
  4. Validate: tests pass; view the SVG once in a browser or the dev vault at light and dark contrast.
  5. Success: an own monochrome glyph that follows the theme colour. `[ref: PRD/F3]`

- [ ] **T1.6 Move ConfirmModal to src/ui** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `src/settings/subtabs/GeneralSubtab.ts` L273-329.
  2. Test (`test/ui/ConfirmModal.test.ts`, NEW; the cases are moved from the GeneralSubtab tests where they exist):
     - The confirm button resolves true; Cancel resolves false; Escape/close resolves false; it resolves only once.
     - A `confirmLabel` option replaces the hard-coded "Purge" label, so the modal can be reused for deleting rules; the default label stays "Purge".
  3. Implement: `src/ui/ConfirmModal.ts`; `GeneralSubtab.ts` re-exports it until Phase 3 deletes the file.
  4. Validate: all tests pass; lint clean.
  5. Success: one shared confirmation dialog for purge and delete. `[ref: PRD/F4]` `[ref: PRD/F5]`

- [ ] **T1.7 Phase validation** `[activity: validate]`

  - Run `npm run build && npm test && npm run lint`.
  - The existing settings UI is unchanged and still works.
  - The new modules match the SDD directory map.
