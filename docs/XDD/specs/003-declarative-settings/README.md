# Specification: 003-declarative-settings

## Status

| Field | Value |
|-------|-------|
| **Created** | 2026-11-29 |
| **Current Phase** | Ready |
| **Last Updated** | 2026-11-29 |

## Documents

| Document | Status | Notes |
|----------|--------|-------|
| requirements.md | completed | Approved 2026-11-29 |
| solution.md | completed | Approved 2026-11-29; ADR-1..10 confirmed |
| plan/ | completed | Approved 2026-11-29; 4 phases, 23 tasks |

**Status values**: `pending` | `in_progress` | `completed` | `skipped`

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-11-29 | Spec created for issue #33 | Kokoro handoff 2026-11-27 (ADR-032) requires the migration via the spec workflow |
| 2026-11-29 | Start with PRD; Standard research mode | User choice |
| 2026-11-29 | Rule editor = form modal (Add and Edit); amends spec 001 ADR-10 "no modal" | Declarative settings have no inline slot; Obsidian docs recommend a form modal for multi-field entries (Linter pattern); unifies Import/Export error display |
| 2026-11-29 | Rule row = custom render row: name, summary, badges, per-device toggle, icon buttons Edit / Run now / Run dry-run; Delete via list `onDelete` with confirm; ⋯ overflow menu dropped | Uses native list affordances while keeping every current action |
| 2026-11-29 | minAppVersion 1.13.1 | Enables page `displayValue`/`status` for the Import/Export entries; item `id` (1.14) not needed with modal editors |
| 2026-11-29 | Main page order: header → general options (no heading) → "Rules" (two sub-pages: Import rules, Export rules) → "Audit log" → "Developer" | User choice in PRD review |
| 2026-11-29 | Numeric General settings use declarative `number` + `validate` (inline error, not saved) instead of silent revert | Native pattern, clearer feedback; units (s, MB) kept via value adapter |
| 2026-11-29 | PRD approved; continue to SDD | User approval |
| 2026-11-29 | SDD ADR-1 sync snapshot SettingsModel; ADR-4 Setting-API rule rows; ADR-5 modal wraps existing editors; ADR-8 port Manabi declarative renderer mock | User choice (recommended options) |
| 2026-11-29 | SDD ADR-2/3/6/9 confirmed; ADR-7 icon = ferry on a wave (Lucide-style SVG); ADR-10 amend spec 001 ADR-10 with dated note | User choice |
| 2026-11-29 | Finalize after SDD; PLAN in a later session | User choice |
| 2026-11-29 | PLAN approved; specification finalized (readiness HIGH) | User approval |

## Context

Migrate the Hakobi settings tab from the imperative `display()` API to Obsidian's declarative `getSettingDefinitions()` (Obsidian 1.13+), per Kokoro ADR-032. Kokoro pins the target shape only; registry shape, file layout and tests are Hakobi's call.

- Issue: #33
- Branch: `feat/33-declarative-settings`
- Source: `_inbox/from-kokoro/2026-11-27_kokoro-to-hakobi_declarative-settings-adr-032.md`
- Affects SDD ADR-10 of spec 001 (`docs/XDD/specs/001-v0-1/solution.md`): three subtabs → General (top, no heading) + `page` Import + `page` Export.

---
*This file is managed by the xdd-meta skill.*
