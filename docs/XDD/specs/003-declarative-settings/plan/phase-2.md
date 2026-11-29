---
title: "Phase 2: Settings model and definition builders"
status: in_progress
version: "1.0"
phase: 2
---

# Phase 2: Settings model and definition builders

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Building Block View/Interface Specifications/Internal API Changes]`
- `[ref: SDD/Implementation Examples]` (header row, unit control, rules page traced walkthrough, rule row)
- `[ref: SDD/Runtime View; Primary Flow, Error Handling, Complex Logic]`
- `[ref: SDD/Cross-Cutting Concepts/User Interface & UX; search metadata table]`
- `[ref: PRD/Detailed Feature Specifications; Business Rules 1-6, Edge Cases]`

**Key Decisions**:
- ADR-1: `SettingsModel` is the only caller of `onChange` (→ `tab.update()`); actions persist, call the scheduler hook, then refresh.
- ADR-3: builders are pure functions `(ctx) → items` under `src/settings/definitions/`.
- ADR-4: rule rows use the Setting API; Delete goes through the list's `onDelete` + ConfirmModal; cancel triggers `update()`.
- ADR-5: the modal wraps the existing editors; Export gains the error text; a missing-rule guard on save.

**Dependencies**:
- Phase 1 complete.
- T2.1 first. T2.2 to T2.5 and T2.7 can then run in parallel against the `SettingsContext` type from T2.2 (define it first, then branch out). T2.6 needs T2.5 and T2.7.

---

## Tasks

This phase builds every section of the new tab as tested, standalone builders, plus the model and the editor modal. The tab is not wired yet.

- [x] **T2.1 SettingsModel** `[activity: domain-modeling]`

  1. Prime: `[ref: SDD/Internal API Changes; SettingsModel]` `[ref: SDD/Runtime View/Error Handling]` `[ref: SDD/ADR-1]`; `Scheduler.onRuleChanged/onRuleRemoved/runOnce`.
  2. Test (`test/settings/SettingsModel.test.ts`, NEW, with fake stores and scheduler):
     - `load()` fills `globalSettings`, `rules("import"|"export")` and `isEnabled` (absent → false).
     - `refresh()` re-reads and calls `onChange` once.
     - `setEnabled` calls `deviceStore.setEnabled`, then `scheduler.onRuleChanged`, then refresh, in that order.
     - `deleteRule` calls `remove`, then `removeRule`, then `onRuleRemoved`, then refresh.
     - `afterEditorSave(rule)` calls `onRuleChanged`, then refresh; `afterEditorSave(undefined)` refreshes only and never touches the scheduler.
     - `runOnce` shows the notices "Running rule '{name}'…" / "Dry-running rule '{name}'…" and calls `scheduler.runOnce(id, {dryRun})` with no refresh.
     - Failure cases: a rejected store write logs an error, shows the notice "Couldn't save settings: {reason}" and still refreshes.
     - No method is called synchronously from a getter. Getters are pure.
  3. Implement: `src/settings/SettingsModel.ts`.
  4. Validate: unit tests pass; lint clean; the file stays under ~200 LOC.
  5. Success:
     - Mutations follow business rules 2, 3 and 4. `[ref: PRD/Detailed Feature Specifications]`
     - The snapshot is consistent after each action. `[ref: SDD/ADR-1]`

- [x] **T2.2 Settings context and brand header row** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `src/settings/HeaderSection.ts`, `[ref: SDD/Implementation Examples/Example: Brand header row]`, `[ref: SDD/Implementation Gotchas]`.
  2. Test:
     - `test/settings/definitions/header.test.ts` (NEW): the item has `name` "Hakobi" and `searchable: false`, and has `render`. Rendering into the harness shows the name, version, author, Documentation link, tagline and hanko. Three re-renders and a page round trip leave exactly one `.hakobi-settings-header`. `render` returns `undefined`.
     - `test/settings/HeaderSection.test.ts`: adapt to `render(containerEl)` as the only entry point; keep the existing 12 assertions, including no funding links and exactly 2 anchors.
  3. Implement:
     - `src/settings/definitions/context.ts`: the `SettingsContext` type with `app`, `model`, `notices`, `confirm`, `openEditor(direction, rule?)`, `confirmDelete(rule)`, `saveGlobalSettings`, `audit` helpers.
     - `definitions/header.ts`.
     - `HeaderSection` no longer needs a placeholder container in its constructor.
  4. Validate: tests pass; lint clean.
  5. Success:
     - The header is the first row, with no heading and kept out of search. `[ref: PRD/F2]`
     - It is never duplicated. `[ref: SDD/Quality Requirements]`

- [x] **T2.3 General and Developer definitions** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `GeneralSubtab.ts` L92-174 (names, descriptions, defaults), `DEBUG_LOGGING_DESC`, `[ref: SDD/Implementation Examples/Example: Unit-converting control]`, `[ref: SDD/UI & UX; search metadata]`.
  2. Test (`test/settings/definitions/general.test.ts`, `developer.test.ts`, NEW; port the relevant GeneralSubtab assertions):
     - The 4 number rows are top-level, with no group heading, with today's names, descriptions and `min: 1`, and with the keys `perFileTimeoutSec`, `auditRetentionDays`, `auditMaxMb`, `stabilityCheckSec`.
     - Aliases follow the table.
     - The "Developer" group has heading "Developer" and one toggle `debugLogging`, whose `desc` is byte-identical to `DEBUG_LOGGING_DESC` from spec 002. The aliases include "verbose".
     - Through the harness, a valid edit calls `setControlValue` with the display value; 0, -1 and 1.5 show the error and do not save.
  3. Implement: `definitions/general.ts`, `definitions/developer.ts` (move `DEBUG_LOGGING_DESC` here and export it).
  4. Validate: tests pass; lint clean (sentence case).
  5. Success:
     - The general options sit on top without a heading and validate inline. `[ref: PRD/F4]`
     - The debug toggle copy is preserved. `[ref: PRD/F4]`
     - The search synonyms are present. `[ref: PRD/F1]`

- [x] **T2.4 Audit log definitions** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `GeneralSubtab.ts` L137-157, L227-255 (show and purge flows, notices, confirm text).
  2. Test (`test/settings/definitions/auditLog.test.ts`, NEW; port the 5 GeneralSubtab show/purge cases):
     - The group is headed "Audit log". "Show audit log" has a button with the same label. "Purge audit log" has a warning button "Purge audit log now".
     - Show flow: file present → `openInDefaultApp(path)`; absent → notice "No audit log entries yet"; open throws → notice "Couldn't open audit log: {reason} — file is at: {path}".
     - Purge flow: confirmed → `purgeAll` + notice "Audit log purged"; declined → no purge.
     - Both render callbacks return `undefined`; aliases per the table.
     - The purge button is styled destructive (`setDestructive()`, i.e. the `mod-warning` class). This closes a coverage gap found in the T1.1 review.
  3. Implement: `definitions/auditLog.ts` (render rows using `addButton`).
  4. Validate: tests pass; lint clean.
  5. Success: the audit log actions behave exactly as today. `[ref: PRD/F4]`

- [x] **T2.5 Rule row** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime:
     - `ImportSubtab.ts` L199-270 and `ExportSubtab.ts` L69-80, L176-306 (summaries, badges, notices).
     - `[ref: SDD/Implementation Examples/Example: Rule row via the Setting API]`
     - `[ref: SDD/ADR-4]`
  2. Test (`test/settings/definitions/ruleRow.test.ts`, NEW; port the summary and badge cases from both subtab tests):
     - `ruleSummary`: import shows `source → destination`; export shows folder, tag (`[tags] (tagMatch) → dest`) and note variants.
     - `ruleBadges`:
       - `every Nm`, action and onCollision for every rule.
       - Import always adds `flatten`/`mirror`.
       - Export adds `flatten` only when true, and only for folder and tag rules.
       - `dry-run` when set.
     - The rendered row shows name and desc. Its toggle reflects `model.isEnabled` (absent → off) and a flip calls `actions.setEnabled`. The three extra buttons (tooltips Edit / Run now / Run dry-run) call `openEditor(direction, rule)` or `runOnce(rule, false|true)`.
     - The item is `searchable: false`; `render` returns `undefined`; a re-render shows the controls only once.
  3. Implement: `definitions/ruleRow.ts` (pure `ruleSummary` and `ruleBadges`, plus `ruleRowItem(ctx, rule)`).
  4. Validate: tests pass; lint clean.
  5. Success: every per-rule action from today is reachable from the row. `[ref: PRD/F5]`

- [ ] **T2.6 Rules group, pages and lists** `[activity: frontend-ui]`

  1. Prime: `[ref: SDD/Implementation Examples/Example: Rules page with list, add, delete (traced)]`; the empty-state copy from `ImportSubtab`/`ExportSubtab`.
  2. Test (`test/settings/definitions/rules.test.ts`, NEW):
     - The group is headed "Rules" and holds the pages "Import rules" and "Export rules", in that order, with aliases per the table.
     - `displayValue` shows "No rules" / "1 rule" / "N rules" from the snapshot.
     - Each page holds one list with `emptyState` (today's copy), `addItem` names "Add import rule" / "Add export rule", and one row per rule of that direction only.
     - `addItem.action` calls `ctx.openEditor(direction)`.
     - Traced delete with `[A, B]`: `onDelete(1)` confirms "Delete rule 'B'? This cannot be undone.". Confirm → `actions.deleteRule(B)`; cancel → no store call and `update()` is called.
     - Optional Could-have, decide during implementation: `status` is `"warning"` when any rule of that direction is disabled on this device, `null` otherwise.
  3. Implement: `definitions/rules.ts`; `confirmDelete` in the context uses ConfirmModal with `confirmLabel: "Delete"`.
  4. Validate: tests pass; lint clean.
  5. Success:
     - The rules pages list, add and delete per business rules 3, 4 and 6. `[ref: PRD/F5]`
     - The counts are current after navigating back. `[ref: PRD/F5]`

- [ ] **T2.7 Rule editor modal and editor alignment** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `ImportRuleEditor.ts` (revalidate L160-207, error block), `ExportRuleEditor.ts` (`buildCandidate` L151-203), `[ref: SDD/ADR-5]`, `[ref: SDD/Runtime View/Error Handling]`.
  2. Test:
     - `test/settings/editor/RuleEditorModal.test.ts` (NEW):
       - Opening for create renders the matching editor into `contentEl`, with the title "New import rule" / "New export rule" ("Edit …" when editing).
       - Save → resolves with the rule and closes.
       - Cancel, Escape or close → resolves `undefined`, exactly once.
     - `ExportRuleEditor.test.ts`: an invalid rule or scope violation shows the text in `[data-role=scope-error]` (same format as Import) and keeps Save disabled. This is a regression test for the old Export behaviour.
     - Both editor tests: editing a rule whose id is no longer in `ruleStore.getById` shows the notice "This rule no longer exists", calls neither `update` nor `add`, and calls `onDone(undefined)`.
     - The existing editor tests stay green.
  3. Implement: `src/settings/editor/RuleEditorModal.ts`; the error text and missing-rule guard in both editors.
  4. Validate: tests pass; lint clean; the existing editor and scope-wiring tests are unchanged and pass.
  5. Success:
     - One editor form for add and edit, with the same error display for both directions. `[ref: PRD/F6]`
     - The edge case of a rule deleted on another device is handled. `[ref: PRD/Edge Cases]`

- [ ] **T2.8 Phase validation** `[activity: validate]`

  - Run `npm run build && npm test && npm run lint`.
  - Every builder is pure (no I/O in builders).
  - Every render callback returns `undefined` or a function.
  - The old tab still works, since nothing is wired yet.
