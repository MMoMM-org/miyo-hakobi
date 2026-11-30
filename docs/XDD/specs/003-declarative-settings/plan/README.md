---
title: "Declarative settings: searchable, native settings tab (Kokoro ADR-032)"
status: approved
version: "1.0"
---

# Implementation Plan

## Validation Checklist

### CRITICAL GATES (Must Pass)

- [x] All `[NEEDS CLARIFICATION: ...]` markers have been addressed
- [x] All specification file paths are correct and exist
- [x] Each phase follows TDD: Prime → Test → Implement → Validate
- [x] Every task has verifiable success criteria
- [x] A developer could follow this plan independently

### QUALITY CHECKS (Should Pass)

- [x] Context priming section is complete
- [x] All implementation phases are defined with linked phase files
- [x] Dependencies between phases are clear (no circular dependencies)
- [x] Parallel work is properly tagged with `[parallel: true]`
- [x] Activity hints provided for specialist selection `[activity: type]`
- [x] Every phase references relevant SDD sections
- [x] Every test references PRD acceptance criteria
- [x] Integration & E2E tests defined in final phase
- [x] Project commands match actual project setup

---

## Output Schema

### PLAN Status Report

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| specId | string | Yes | Spec identifier (NNN-name format) |
| title | string | Yes | Feature title |
| status | enum: `DRAFT`, `IN_REVIEW`, `COMPLETE` | Yes | Document readiness |
| phases | PhaseStatus[] | Yes | Status of each implementation phase |
| totalTasks | number | Yes | Total tasks across all phases |
| parallelTasks | number | Yes | Tasks marked `[parallel: true]` |
| specReferences | number | Yes | Count of `[ref: ...]` specification links |
| clarificationsRemaining | number | Yes | Count of `[NEEDS CLARIFICATION]` markers |

### PhaseStatus

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| phase | number | Yes | Phase number |
| name | string | Yes | Phase name |
| status | enum: `COMPLETE`, `NEEDS_CLARIFICATION`, `IN_PROGRESS` | Yes | Current state |
| tasks | number | Yes | Task count in this phase |
| file | string | Yes | Path to phase file (phase-N.md) |
| detail | string | No | What needs clarification or what's in progress |

---

## Specification Compliance Guidelines

### How to Ensure Specification Adherence

1. **Before Each Phase**: Complete the Pre-Implementation Specification Gate
2. **During Implementation**: Reference specific SDD sections in each task
3. **After Each Task**: Run Specification Compliance checks
4. **Phase Completion**: Verify all specification requirements are met

### Deviation Protocol

When implementation requires changes from the specification:
1. Document the deviation with clear rationale
2. Obtain approval before proceeding
3. Update SDD when the deviation improves the design
4. Record all deviations in this plan for traceability

**Recorded deviations / review overrides**
- 2026-11-29 T1.5: code review asked to pass only inner SVG content to `addIcon`. Rejected: `obsidian.d.ts` 1.14.4 documents `addIcon` with a complete `<svg …>` element. The dev-vault visual check at release time (T3.5) confirms rendering.
- 2026-11-29 T2.6: page `aliases` are passed through a widened type (`SettingDefinitionPage & { aliases }`), because the 1.14.4 d.ts declares no aliases on pages. Whether Obsidian search reads them is unverified; check it in the T3.5 manual smoke test. Page names and descriptions still contain "import" and "export".
- 2026-11-29 T2.6: the delete confirmation text is unified for both directions to "Delete rule '{name}'? This cannot be undone." (button "Delete"). Export previously said `Delete export rule "{name}"? …`.
- 2026-11-29 T2.6: the could-have status warning is implemented: a page entry shows a warning marker when any of its rules is disabled on this device.
- 2026-11-30 T3.5 smoke test: the status warning is removed again. The host's red marker has no tooltip, and the page showed no explanation, so a deliberately disabled rule looked like an error. The page value now reads e.g. "2 rules, 1 off". The rule editor's error text is styled (`--text-error`, spacing above Save / Cancel).
- 2026-11-29 T2.1: notices are finer-grained than the SDD error table: "Couldn't save settings", "Saved, but couldn't reschedule rule '{name}'", "Deleted, but couldn't unschedule rule '{name}'", "Couldn't run rule '{name}'", and "Couldn't refresh settings".
- 2026-11-29 T3.1+T3.2: done as one unit, because the new tab constructor needs the main.ts wiring for the build to stay green. The debug-logging test migration moved here from T3.3. `setControlValue` syncs from the live settings instead of calling `refresh()`, so control saves don't redraw the tab (SDD Complex Logic). The settings context construction was extracted to `src/settings/buildSettingsContext.ts` to keep main.ts thin.
- 2026-11-29 T1.4: the `key` field is omitted from ControlKey entries; the record key carries the name (spec review: acceptable, single source of truth).

## Metadata Reference

- `[parallel: true]` - Tasks that can run concurrently
- `[component: component-name]` - For multi-component features
- `[ref: document/section; lines: 1, 2-3]` - Links to specifications, patterns, or interfaces and (if applicable) line(s)
- `[activity: type]` - Activity hint for specialist agent selection

### Success Criteria

**Validate** = Process verification ("did we follow TDD?")
**Success** = Outcome verification ("does it work correctly?")

```markdown
# Single-line format
- Success: [Criterion] `[ref: PRD/AC-X.Y]`

# Multi-line format
- Success:
  - [ ] [Criterion 1] `[ref: PRD/AC-X.Y]`
  - [ ] [Criterion 2] `[ref: SDD/Section]`
```

---

## Context Priming

*GATE: Read all files in this section before starting any implementation.*

**Specification**:

- `docs/XDD/specs/003-declarative-settings/requirements.md` - Product Requirements (F1–F9; ACs referenced as `PRD/F<n>`)
- `docs/XDD/specs/003-declarative-settings/solution.md` - Solution Design (ADR-1..10)
- `docs/XDD/specs/003-declarative-settings/README.md` - Decision log
- `_inbox/from-kokoro/2026-11-27_kokoro-to-hakobi_declarative-settings-adr-032.md` - Kokoro target shape
- `node_modules/obsidian/obsidian.d.ts` (after T1.1) - declarative API types
- Manabi reference (in-house, `MMoMM-org/obsidian-manabi`): `test/__mocks__/obsidian/settings.ts`, `test/ui/settings/harness.ts`, `src/ui/settings/SettingsTab.ts` (fetch with `gh api repos/MMoMM-org/obsidian-manabi/contents/<path> --jq .content | base64 -d`)

**Key Design Decisions**:

- **ADR-1**: Sync snapshot `SettingsModel`, filled before `addSettingTab` and refreshed after every mutation, then `tab.update()`. Definitions never do I/O.
- **ADR-2**: `getControlValue`/`setControlValue` are backed by the `CONTROL_KEYS` table (unit conversion, positive-integer validation). Saving goes through the existing `main.ts` wrapper.
- **ADR-4/5**: Rule rows use the Setting API inside a `list` (toggle + Edit / Run now / Run dry-run icons; delete via `onDelete` + confirm). The editor is a `RuleEditorModal` that wraps the existing editors.
- **ADR-8**: A declarative renderer mock + harness ported from Manabi drives the tests.
- **ADR-9**: `obsidian` devDependency 1.14.4 exact, peer `>=1.13.1`, `minAppVersion` 1.13.1. No item `id`, no `secret`.

**Implementation Context**:

```bash
# Testing
npm test                    # vitest (unit + e2e under test/)
npm run test:coverage       # v8 coverage

# Quality
npm run lint                # eslint (obsidianmd 0.6.0) + stylelint styles.css; target 0 errors, 0 warnings
npm run build               # tsc -noEmit -skipLibCheck + esbuild production (type check)

# Full validation
npm run build && npm test && npm run lint
```

---

## Implementation Phases

Each phase is defined in a separate file. Tasks follow red-green-refactor: **Prime** (understand context), **Test** (red), **Implement** (green), **Validate** (refactor + verify).

> **Tracking Principle**: Track logical units that produce verifiable outcomes. The TDD cycle is the method, not separate tracked items.

- [x] [Phase 1: Foundations](phase-1.md)
- [x] [Phase 2: Settings model and definition builders](phase-2.md)
- [ ] [Phase 3: Tab, wiring and removal of the subtabs](phase-3.md)
- [ ] [Phase 4: Documentation, spec amendments and final validation](phase-4.md)

---

## Plan Verification

Before this plan is ready for implementation, verify:

| Criterion | Status |
|-----------|--------|
| A developer can follow this plan without additional clarification | ✅ |
| Every task produces a verifiable deliverable | ✅ |
| All PRD acceptance criteria map to specific tasks | ✅ |
| All SDD components have implementation tasks | ✅ |
| Dependencies are explicit with no circular references | ✅ |
| Parallel opportunities are marked with `[parallel: true]` | ✅ |
| Each task has specification references `[ref: ...]` | ✅ |
| Project commands in Context Priming are accurate | ✅ |
| All phase files exist and are linked from this manifest as `[Phase N: Title](phase-N.md)` | ✅ |

### Traceability (PRD feature → tasks)

| PRD | Tasks |
|-----|-------|
| F1 Searchable settings | T2.3, T2.4, T2.6, T3.4 |
| F2 Brand header first | T2.2, T3.1, T3.4 |
| F3 Sidebar icon | T1.5, T3.1, T3.2 |
| F4 General on top, no subtab strip | T1.4, T2.3, T2.4, T3.1, T3.3 |
| F5 Rules pages | T2.1, T2.5, T2.6, T3.4 |
| F6 Rule editor form | T2.7, T3.4 |
| F7 Status-bar link | T3.2 |
| F8 No data migration | T1.3, T3.4 |
| F9 Minimum version / lint | T1.1, T3.4, T4.3 |
| Should: docs, ADR-10 amendment | T4.1, T4.2 |
| Could: disabled-rule warning marker | T2.6 (optional step) |

### SDD component → tasks

| Component | Task |
|-----------|------|
| Version/dependency bump (ADR-9) | T1.1 |
| Declarative renderer mock + harness (ADR-8) | T1.2 |
| `RuleStore.list`, `DeviceStore.enablementSnapshot` | T1.3 |
| `controlValues.ts` (ADR-2) | T1.4 |
| `icon.ts` (ADR-7) | T1.5 |
| `src/ui/ConfirmModal.ts` | T1.6 |
| `SettingsModel.ts` (ADR-1) | T2.1 |
| `definitions/context.ts`, `header.ts`, `HeaderSection` change | T2.2 |
| `definitions/general.ts`, `developer.ts` | T2.3 |
| `definitions/auditLog.ts` | T2.4 |
| `definitions/ruleRow.ts` (ADR-4) | T2.5 |
| `definitions/rules.ts` | T2.6 |
| `editor/RuleEditorModal.ts` + editor changes (ADR-5) | T2.7 |
| `SettingsTab.ts` rewrite | T3.1 |
| `main.ts` wiring, `StatusBar.ts` (ADR-6) | T3.2 |
| Subtab deletion, CSS, coupled tests, compliance map (ADR-10) | T3.3 |
| Spec 001 amendment, decisions.md (ADR-10) | T4.1 |
| User docs | T4.2 |
