---
title: "Phase 3: Tab, wiring and removal of the subtabs"
status: completed
version: "1.0"
phase: 3
---

# Phase 3: Tab, wiring and removal of the subtabs

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Building Block View/Interface Specifications/Internal API Changes; HakobiSettingsTab, StatusBarDeps]`
- `[ref: SDD/Runtime View; Primary Flow, Secondary Flow]`
- `[ref: SDD/Implementation Gotchas]`
- `[ref: SDD/Quality Requirements]`, `[ref: SDD/Acceptance Criteria]`
- `[ref: SDD/Architecture Decisions; ADR-6, ADR-10]`

**Key Decisions**:
- The tab composes the builders, sets `icon`, and overrides `getControlValue`/`setControlValue`. It does not override `display()`.
- `model.load()` must finish before `addSettingTab()` (CON-4, a gotcha).
- ADR-6: `openSettings()` has no subtab argument and no `display()` call.
- ADR-10: the compliance traceability map points at the new files.

**Dependencies**:
- Phase 2 complete. T3.1 before T3.2. T3.3 after T3.2. T3.4 last.

---

## Tasks

This phase replaces the imperative tab with the declarative one, wires it in `main.ts`, removes the subtab code and CSS, and proves the whole thing end to end.

- [x] **T3.1 Declarative HakobiSettingsTab** `[activity: frontend-ui]`

  1. Prime: `src/settings/SettingsTab.ts`, `[ref: SDD/Internal API Changes; HakobiSettingsTab]`, `[ref: SDD/Implementation Examples/Test Examples]`.
  2. Test (`test/settings/SettingsTab.test.ts`, rewrite):
     - `getSettingDefinitions()` order: header, 4 number rows, Rules, Audit log, Developer.
     - `HakobiSettingsTab.prototype` has no own `display`.
     - `icon === HAKOBI_ICON_ID`.
     - Every render item (recursively, including pages and lists) returns `undefined` or a function.
     - `getControlValue` maps through `CONTROL_KEYS` and throws or returns `undefined` for unknown keys (decide and document).
     - `setControlValue` calls `ctx.saveGlobalSettings` with the converted settings, then `model.refresh()`.
     - Building the definitions with stores whose async methods throw still succeeds, which proves there is no I/O.
     - The harness shows no `.hakobi-tab-bar` / `.hakobi-tab`.
     - Remove the old perf-budget assertion; perf tests don't gate.
  3. Implement: rewrite `SettingsTab.ts` (constructor deps `{ model, ctx, header }`; `model.onChange = () => this.update()`).
  4. Validate: tests pass; `obsidianmd/settings-tab/prefer-setting-definitions` no longer fires.
  5. Success:
     - No subtab strip. `[ref: PRD/F4]`
     - Declarative only. `[ref: PRD/F9]` `[ref: SDD/CON-2]`

- [x] **T3.2 main.ts wiring and status-bar link** `[activity: frontend-ui]`

  1. Prime: `src/main.ts` L190-216 and L330-450, `src/ui/StatusBar.ts` L30 and L71-77, `test/main.test.ts`, `test/lifecycle/unload.test.ts`, `test/ui/StatusBar.test.ts`.
  2. Test:
     - `test/main.test.ts`:
       - `addIcon` is called before `addSettingTab`.
       - `model.load()` resolves before `addSettingTab`.
       - `addSettingTab` is called once with a `HakobiSettingsTab`.
       - The `setControlValue` path updates `plugin.globalSettings`, persists, and triggers the rotation check. Port the save-wrapper assertions from `main.debug-logging.test.ts`.
     - `test/ui/StatusBar.test.ts`: a click calls `openSettings()` with no argument, and a failed state clears first.
     - `test/main.test.ts` (openSettings): it calls `setting.open()` + `openTabById("miyo-hakobi")` and never `display`. With `app.setting` absent it is a no-op without throwing.
     - `test/lifecycle/unload.test.ts`: one `addSettingTab` per load cycle; no leaked listeners after unload.
  3. Implement:
     - In `main.ts`: build `SettingsModel`, `SettingsContext` (reusing the existing save wrapper, notices, confirm, audit helpers, `RuleEditorModal`), `HeaderSection` and `HakobiSettingsTab`.
     - Call `registerHakobiIcon()`; `await model.load()` before `addSettingTab`.
     - Change `StatusBar`'s `openSettings` to `() => void`.
     - Remove `openOverflowMenu`, the `Menu` import (if unused) and the subtab construction.
  4. Validate: `npm test` and `npm run build` pass; `main.ts` stays wiring-only.
  5. Success:
     - The status-bar click opens Hakobi settings at the top, rendered once. `[ref: PRD/F7]`
     - The icon shows in the sidebar. `[ref: PRD/F3]`

- [x] **T3.3 Remove the subtabs, migrate coupled tests, clean CSS** `[activity: frontend-ui]`

  1. Prime:
     - `test/main.debug-logging.test.ts` (L16-24, L110-126), `test/debug-logging.e2e.test.ts` (L20-28, L133, L166) and `test/main.scope-wiring.test.ts` (L37-44): they mock module paths to capture deps.
     - `test/spec/compliance.test.ts` (L205-212, L423).
     - `styles.css` (L56-110 tab strip, L131-234 rule card and toggle, the dead classes).
  2. Test:
     - Point the debug-logging tests at the new seam: capture `SettingsContext.saveGlobalSettings`, or drive `tab.setControlValue("debugLogging", true)`. All the debug-logging cases still pass.
     - `scope-wiring` keeps capturing the editor deps (paths unchanged).
     - Compliance map "ADR-10" lists `SettingsTab.ts`, `SettingsModel.ts`, `HeaderSection.ts`, `definitions/*.ts` and `editor/RuleEditorModal.ts`. Every listed file exists (the existing assertion style).
     - A stylelint pass; a test or grep that no source references `hakobi-tab`, `hakobi-rule-row` or `hakobi-toggle`.
  3. Implement:
     - Delete `src/settings/subtabs/` and their tests (their cases were ported in Phase 2).
     - Delete the obsolete CSS.
     - Adapt `.hakobi-settings-header` to sit inside a setting row (flex inside `settingEl`; drop the left padding that duplicated the row padding).
  4. Validate: `npm run build && npm test && npm run lint` give 0 errors and **0 warnings**.
  5. Success:
     - No subtab code or CSS remains. `[ref: PRD/F4]`
     - The traceability map is truthful. `[ref: SDD/ADR-10]`

- [x] **T3.4 End-to-end settings tests and compatibility** `[activity: test-strategy]`

  1. Prime: `[ref: SDD/Acceptance Criteria]`, `[ref: SDD/Quality Requirements]`, the PRD feature list F1-F9.
  2. Test (`test/settings/settings.e2e.test.ts`, NEW; real `main.ts` onload with the mock host and fixture data):
     - **Compatibility:** a 0.3.0 `data.json` fixture (import and export rules, custom global settings) plus a `device.json` with mixed enablement. After load the tab shows the same values, counts and toggle states; nothing is written during load. `[ref: PRD/F8]`
     - **Search:** `searchIndex()` contains every inventory option, both rules pages and the PRD synonyms ("verbose", "retention", "timeout", "log"). It contains no header, rule rows or empty state. `[ref: PRD/F1]`
     - **Add/edit/delete journey:**
       - Open "Export rules", then `+`; fill a tag rule in the modal; Save.
       - The row appears with the toggle on, and the scheduler's `onRuleChanged` is called.
       - The main-page count reads "1 rule".
       - Edit (rename): the row is updated.
       - Toggle off: the per-device state is persisted.
       - Delete: cancel, then the row is restored; confirm, then the row is gone and `onRuleRemoved` is called.
       - `[ref: PRD/F5, F6]`
     - **Navigation stability:** 3× page open/back/update leaves exactly one header and no duplicated controls. `[ref: PRD/F2]`
     - **Status bar:** a click opens the tab root. `[ref: PRD/F7]`
     - **Live debug:** flipping debug logging takes effect without a reload. `[ref: PRD/F4]`
  3. Implement: the fixtures under `test/fixtures/settings-0.3.0/`; any harness gaps found.
  4. Validate: the full suite passes; `npm run test:coverage` shows the new `src/settings/**` files at ≥ 90% lines.
  5. Success: every PRD Must feature has a passing end-to-end check. `[ref: PRD/Feature Requirements]`

- [x] **T3.5 Phase validation** `[activity: validate]`

  - Run `npm run build && npm test && npm run lint`: 0 errors, 0 warnings.
  - Manual smoke check in the dev vault (`test/Hakobi`, `npm run dev`) on Obsidian ≥ 1.13.1:
    - Search finds "retention".
    - The header shows once.
    - The icon shows in the sidebar.
    - Adding a rule works through the modal.
    - Record the result in the PR description. Not a gate for automation.

**T3.5 result (2026-11-30, Obsidian on macOS, dev vault with Hot Reload):** search finds "retention", "verbose" and "import" (page aliases work); the header shows once after page round trips; the ferry icon renders in the sidebar; focus stays while typing numbers; adding a rule through the modal works; the status bar opens the tab. Fixed during the check: the rules-page warning marker (replaced by "N rules, K off") and the editor error styling (fb5eceb).
