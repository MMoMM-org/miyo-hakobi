// Obsidian declarative-settings type surface (SDD 003, ADR-9).
//
// WHY this module exists:
// The declarative settings UI (Phase 2+) describes its panels as
// `SettingDefinitionItem` trees instead of imperative `Setting` builders.
// This file is the single place that names that Obsidian type for Hakobi, so
// the settings layer depends on one alias and a version-gated import. It is
// type-only (erased at build time) and is deliberately NOT re-exported from
// `./index.ts`, which must stay free of Obsidian imports.
//
// It lives under `src/` (tsconfig `include: src/**/*.ts`) so that
// `npm run build` (tsc) proves `obsidian` 1.14.4 exports the type. Only the
// 1.13.x declarative API is used (ADR-9): no `id`, no `secret` fields.

import type { SettingDefinitionItem } from "obsidian";

export type ObsidianSettingDefinitionItem = SettingDefinitionItem;
