---
title: "Phase 4: Documentation, spec amendments and final validation"
status: completed
version: "1.0"
phase: 4
---

# Phase 4: Documentation, spec amendments and final validation

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: PRD/Should Have Features]`
- `[ref: SDD/Architecture Decisions; ADR-10]`
- `[ref: SDD/Implementation Context/Documentation Context]`
- `[ref: SDD/Risks and Technical Debt/Known Technical Issues]` (audit-log label mismatch)
- `[ref: SDD/Deployment View]`

**Key Decisions**:
- ADR-10: amend spec 001 ADR-10 in place, with the dated note "Amended 2026-11-29 by spec 003", and refresh spec 001's UX section and UI visualization guide.
- Screenshots need real captures by the maintainer (issue #28 is absorbed). The plan lists the shots; automation does not produce them.

**Dependencies**:
- Phase 3 complete. T4.1 and T4.2 can run in parallel. T4.3 comes last.

---

## Tasks

This phase brings the specs, memory and user docs in line with the shipped layout and closes the handoff loop.

- [x] **T4.1 Amend spec 001 and the decisions memory** `[activity: documentation]` `[parallel: true]`

  1. Prime: `docs/XDD/specs/001-v0-1/solution.md` (ADR-10 L1133-1136, UX L971-976, UI guide L991+, file trees L396-401 and L453-458), `docs/ai/memory/decisions.md` L3-16.
  2. Test:
     - `test/spec/compliance.test.ts` still passes with the updated ADR-10 map.
     - `rg -n "subtab" docs/XDD/specs/001-v0-1/solution.md` returns only lines inside the dated amendment note or history.
  3. Implement:
     - Rewrite ADR-10 to: declarative tab; header row; general rows; Rules pages with lists; modal rule editor; audit log via the OS default app (unchanged). Add the amendment note and a link to spec 003.
     - Update the UX section, the ASCII mockups and the file trees.
     - Update `decisions.md` (replace "manual subtabs / inline expand" with the spec 003 layout and its rationale).
  4. Validate: docs lint, if any; the links resolve.
  5. Success: the specs and memory describe the current architecture. `[ref: SDD/ADR-10]`

- [x] **T4.2 User documentation refresh** `[activity: documentation]` `[parallel: true]`

  1. Prime:
     - `docs/configuration.md` (whole file), `README.md` L46, L60-61, L70-85.
     - `docs/how-it-works.md` L23, L127; `docs/troubleshooting.md` L9, L13-14, L36, L70, L85.
     - `docs/audit-log.md` L91-92, L102, L109, L129; `docs/debug-logging.md` L9, L102; `docs/per-device.md` L33, L47.
  2. Test: `rg -n -i "subtab|overflow menu|inline editor|⋯" docs README.md` returns no current-UI references.
  3. Implement:
     - Restructure `configuration.md`: main page (general options), Rules, rules pages, rule editor form, per-rule actions, per-device toggle, audit log, Developer, status bar ("opens Hakobi settings"), and settings search tips (the synonyms).
     - Fix the audit-log label ("Max log size (MB)").
     - Verify the claim that purge "writes a single post-purge marker entry" against `AuditLog.purgeAll`, and correct it if wrong.
     - Note the minimum Obsidian version 1.13.1 in the README requirements.
     - Add a screenshot checklist to the PR description. The maintainer captures these against the existing file names:
       - `hakobi_general_settings.png`, `hakobi_import_with_existing_rule.png`, `hakobi_import_rule.png`
       - `hakobi_export_rules_with_rules.png`
       - `hakobi_export_folder_rule.png`, `hakobi_export_tag_rule.png`, `hakobi_export_note_rule.png`
       - drop `hakobi_import_with_existing_rule_hamburger.png` (the overflow menu is gone)
  4. Validate: the links resolve; the image references match the existing files, or are flagged for replacement.
  5. Success:
     - The docs follow the new layout. `[ref: PRD/Should Have Features]`
     - Issue #28 is addressed once the captures land.

- [x] **T4.3 Final validation and release readiness** `[activity: validate]`

  - Run `npm run build && npm test && npm run lint`: 0 errors, 0 warnings. Confirm coverage of `src/settings/**` is ≥ 90%.
  - Walk the PRD acceptance criteria F1-F9 against the tests, and the SDD acceptance criteria against the code. Record any deviation in the plan README (Deviation Protocol).
  - Check that `manifest.json` `minAppVersion` is 1.13.1 and the PR title is `feat(settings): …` (semantic-release cuts 0.4.0).
  - Prepare the handoff close: after merge, `inbox-set-status.sh _inbox/from-kokoro/2026-11-27_kokoro-to-hakobi_declarative-settings-adr-032.md done "spec 003, PR #<n>"`. Update `docs/ai/memory/context.md`.

**T4.3 result (2026-11-30):** build, 1118 tests and lint clean (0 errors, 0 warnings); `src/settings/**` line coverage 98.7% (`definitions/context.ts` is type-only); `minAppVersion` 1.13.1. PRD F1-F9 are covered by `test/settings/settings.e2e.test.ts` and the unit suites (T3.4). Screenshots for #28 still need captures by the maintainer.
