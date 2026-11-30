---
title: "Declarative settings: searchable, native settings tab (Kokoro ADR-032)"
status: approved
version: "1.0"
---

# Solution Design Document

## Validation Checklist

### CRITICAL GATES (Must Pass)

- [x] All required sections are complete
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Architecture pattern is clearly stated with rationale
- [x] **All architecture decisions confirmed by user**
- [x] Every interface has specification

### QUALITY CHECKS (Should Pass)

- [x] All context sources are listed with relevance ratings
- [x] Project commands are discovered from actual project files
- [x] Constraints → Strategy → Design → Implementation path is logical
- [x] Every component in diagram has directory mapping
- [x] Error handling covers all error types
- [x] Quality requirements are specific and measurable
- [x] Component names consistent across diagrams
- [x] A developer could implement from this design
- [x] Implementation examples use actual schema column names (not pseudocode), verified against migration files
- [x] Complex queries include traced walkthroughs with example data showing how the logic evaluates

---

## Output Schema

### SDD Status Report

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| specId | string | Yes | Spec identifier (NNN-name format) |
| architecture | ArchitectureSummary | Yes | Architecture overview |
| sections | SectionStatus[] | Yes | Status of each SDD section |
| adrs | ADRStatus[] | Yes | Architecture decision statuses |
| validationPassed | number | Yes | Validation items passed |
| validationPending | number | Yes | Validation items pending |
| nextSteps | string[] | Yes | Recommended next actions |

### ArchitectureSummary

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| pattern | string | Yes | Selected architecture pattern |
| keyComponents | string[] | Yes | Main system components |
| externalIntegrations | string[] | No | External services integrated |

### SectionStatus

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| name | string | Yes | Section name |
| status | enum: `COMPLETE`, `NEEDS_DECISION`, `IN_PROGRESS` | Yes | Current state |
| detail | string | No | What decision is needed or what's in progress |

### ADRStatus

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| id | string | Yes | ADR identifier (e.g., ADR-1) |
| name | string | Yes | Decision name |
| status | enum: `CONFIRMED`, `PENDING` | Yes | Confirmation state |

---

## Constraints

- CON-1: TypeScript strict mode, desktop-only Obsidian plugin, esbuild bundle. No new runtime dependencies. `obsidian` becomes an exact-pinned devDependency (types only; it is external at runtime).
- CON-2: Kokoro ADR-032 target shape (handoff 2026-11-27): declarative only (`getSettingDefinitions()`, no `display()`), brand header as the first headingless `render` row with `searchable: false`, `SettingTab.icon` via `addIcon` with an own SVG, general settings first without a heading, sentence-case group headings, `page` for large areas, `list` for collections, `aliases` for search.
- CON-3: minAppVersion **1.13.1** (README decision 2026-11-29). The design may use the 1.13.0 API plus the 1.13.1 additions (`page.displayValue`, `page.status`), but not item `id` (1.14.0) or `secret` (1.13.2).
- CON-4: `getSettingDefinitions()` is called synchronously at `addSettingTab()` (for search indexing) and on every display/`update()`. It must not perform I/O or have side effects.
- CON-5: A `render` callback must return a cleanup function or `undefined`; any other return value crashes 1.13 when switching pages (ADR-032 pitfall).
- CON-6: The data format (`data.json` `{schemaVersion: 1, rules, globalSettings}`, `device.json` enablement map) stays unchanged: no migration (PRD F8).
- CON-7: MiYo Constitution: no telemetry or network surface; filesystem and permission paths need happy- and failure-path tests (L1); a bug fix needs a regression test (L2). GPL code (Notebook Navigator) may inform patterns only.
- CON-8: TDD is mandatory (`src/CLAUDE.md`); `main.ts` stays thin wiring; lint (`eslint-plugin-obsidianmd` 0.6.0) passes with zero errors and, after this spec, zero warnings.

## Implementation Context

**IMPORTANT**: You MUST read and analyze ALL listed context sources to understand constraints, patterns, and existing architecture.

### Required Context Sources

#### Documentation Context
```yaml
- doc: docs/XDD/specs/003-declarative-settings/requirements.md
  relevance: CRITICAL
  why: "Features F1-F9, acceptance criteria, business rules for rules pages and the editor"

- doc: docs/XDD/specs/003-declarative-settings/README.md
  relevance: CRITICAL
  why: "Decision log: editor = modal, row layout, minAppVersion 1.13.1, inline numeric validation, page order"

- doc: _inbox/from-kokoro/2026-11-27_kokoro-to-hakobi_declarative-settings-adr-032.md
  relevance: CRITICAL
  why: "Kokoro's pinned target shape and pitfalls (ADR-032)"

- doc: docs/XDD/specs/001-v0-1/solution.md
  relevance: HIGH
  why: "ADR-10 (L1133-1136), UX section (L971-976), UI visualization guide (L991+) and file trees (L396-401, L453-458) describe the subtab layout this spec replaces; ADR-10 gets amended"

- doc: docs/XDD/specs/002-debug-logging-switch/requirements.md
  relevance: HIGH
  why: "Debug toggle placement and exact description copy that must survive (AC L110, L115)"

- doc: docs/ai/memory/decisions.md
  relevance: MEDIUM
  why: "Records the 'mirror Kado IA / manual subtabs / inline expand' decision; to be updated"

- doc: docs/configuration.md, README.md, docs/how-it-works.md, docs/troubleshooting.md, docs/audit-log.md, docs/debug-logging.md, docs/per-device.md
  relevance: MEDIUM
  why: "User docs that mention subtabs / inline editor (PRD Should-have)"

- doc: https://raw.githubusercontent.com/obsidianmd/obsidian-developer-docs/main/en/Plugins/User%20interface/Settings.md
  relevance: HIGH
  why: "Declarative settings guide and style rules"

- doc: https://raw.githubusercontent.com/obsidianmd/obsidian-developer-docs/main/en/Plugins/Guides/Migrate%20to%20declarative%20settings.md
  relevance: HIGH
  why: "Migration guide (Path A = declarative only)"
```

#### Code Context
```yaml
- file: src/settings/SettingsTab.ts
  relevance: CRITICAL
  why: "Current imperative tab with subtab strip; becomes the declarative tab"

- file: src/settings/subtabs/GeneralSubtab.ts, ImportSubtab.ts, ExportSubtab.ts
  relevance: CRITICAL
  why: "Inventory of every control, notice, confirm text and badge; logic moves into definition builders, the files are deleted"

- file: src/settings/editor/ImportRuleEditor.ts, ExportRuleEditor.ts
  relevance: CRITICAL
  why: "Rule editors reused inside the modal (renderForCreate/renderForEdit + onDone)"

- file: src/settings/HeaderSection.ts
  relevance: HIGH
  why: "Brand header; rendered into the first render row"

- file: src/main.ts (L190-216 status bar, L330-450 settings wiring)
  relevance: CRITICAL
  why: "Wiring of stores, editors, subtabs, header, tab; global-settings save wrapper with rotation; openSettings deep link"

- file: src/persistence/RuleStore.ts, src/persistence/DeviceStore.ts
  relevance: HIGH
  why: "Async stores with internal caches; the settings model needs synchronous snapshots"

- file: src/scheduler/Scheduler.ts (onRuleChanged L185, onRuleRemoved L200, runOnce L209)
  relevance: HIGH
  why: "Side effects after rule mutations"

- file: src/ui/StatusBar.ts (L30, L71-77)
  relevance: MEDIUM
  why: "openSettings('general') callback and SettingsSubtab type"

- file: test/__mocks__/obsidian.ts (PluginSettingTab L366-377, Setting L242-292)
  relevance: CRITICAL
  why: "Mock must learn the declarative API (renderer, addIcon, ExtraButton, SettingGroup)"

- file: test/main.debug-logging.test.ts, test/debug-logging.e2e.test.ts, test/main.scope-wiring.test.ts, test/spec/compliance.test.ts (L205-212)
  relevance: HIGH
  why: "Tests coupled to GeneralSubtab / editor module paths and the ADR-10 traceability map"

- file: styles.css
  relevance: MEDIUM
  why: "Header CSS to adapt; tab-strip, rule-card and custom-toggle CSS to delete"

- file: /tmp/.../scratchpad/ref/manabi/test___mocks___obsidian_settings.ts, test_ui_settings_harness.ts, src_ui_settings_SettingsTab.ts
  relevance: HIGH
  why: "In-house reference (MMoMM-org/obsidian-manabi) for the declarative renderer mock, harness and header render row"
```

#### External APIs (if applicable)
```yaml
- service: Obsidian Plugin API (obsidian.d.ts 1.14.4)
  doc: node_modules/obsidian/obsidian.d.ts after the devDependency bump
  relevance: CRITICAL
  why: "PluginSettingTab.getSettingDefinitions/getControlValue/setControlValue/update/refreshDomState, SettingTab.icon, addIcon, SettingDefinition* types"
```

### Implementation Boundaries

- **Must Preserve:**
  - All user-visible actions and copy from the inventory (numeric settings incl. units and defaults; Show/Purge audit log flows and notices; debug toggle with the exact `DEBUG_LOGGING_DESC`; rule summaries, badges, per-device default-deny, Run now/dry-run notices, delete confirm text).
  - Rule validation and the scope guard (`validateRule`, `validateRuleAtSave`) and the editors' create/edit semantics (`add` + `markCreatedHere`, `update`).
  - The global-settings save side effects in `main.ts`: in-memory `this.globalSettings`, `ruleStore.saveGlobalSettings`, best-effort `rotation.checkAndRotate`, live debug source.
  - The data format and `RuleStore`/`DeviceStore` persistence behaviour.
  - Status-bar failure acknowledgement on click.
- **Can Modify:**
  - `SettingsTab.ts` (rewrite), `HeaderSection.ts` (container handling only), the editors (add the error text to Export, an `onDone` path for missing rules), `StatusBar.ts` (callback type), `main.ts` wiring, `styles.css`, the obsidian mock, the affected tests, the docs.
  - Additive sync read accessors on `RuleStore` and `DeviceStore`.
- **Must Not Touch:**
  - Domain, runner, scheduler logic, audit log format, `data.json`/`device.json` shape.

### External Interfaces

#### System Context Diagram

```mermaid
graph TB
    User[Vault owner] -->|settings search, clicks| Obsidian[Obsidian settings modal 1.13.1+]
    Obsidian -->|getSettingDefinitions / getControlValue / setControlValue| Tab[HakobiSettingsTab]
    Tab --> Model[SettingsModel snapshot]
    Tab --> Modal[RuleEditorModal]
    Model --> Stores[RuleStore data.json / DeviceStore device.json]
    Model --> Scheduler
    StatusBar -->|openSettings| Obsidian
```

#### Interface Specifications

```yaml
# Inbound Interfaces (what calls this system)
inbound:
  - name: "Obsidian declarative settings host"
    type: In-process API
    format: SettingDefinitionItem[] (obsidian.d.ts 1.13.x)
    authentication: none (in-process)
    doc: obsidian.d.ts SettingTab / PluginSettingTab
    data_flow: "Obsidian reads definitions for render + search; reads/writes control values through getControlValue/setControlValue; invokes render/action/addItem/onDelete callbacks"

  - name: "Status bar click"
    type: In-process callback
    data_flow: "StatusBar → openSettings() → app.setting.open() + openTabById('miyo-hakobi')"

# Outbound Interfaces (what this system calls)
outbound:
  - name: "Obsidian internal settings opener (untyped)"
    type: In-process, undocumented (app.setting)
    criticality: LOW
    data_flow: "open() + openTabById(manifest.id); guarded, no-op when absent"

# Data Interfaces
data:
  - name: "data.json via RuleStore"
    type: Obsidian plugin data (loadData/saveData)
    connection: existing RuleStore
    data_flow: "Unchanged; rules + globalSettings"
  - name: "device.json via DeviceStore"
    type: File in plugin data dir
    connection: existing DeviceStore
    data_flow: "Unchanged; per-device enablement"
```

### Cross-Component Boundaries (if applicable)

Not applicable: no other MiYo component is affected. ADR-032 is Kokoro's decision; Hakobi only reports completion through the handoff status.

### Project Commands

```bash
# Discovered from package.json / CLAUDE.md
Install: npm ci
Dev:     npm run dev
Test:    npm test            # vitest
Lint:    npm run lint        # eslint (obsidianmd 0.6.0) + stylelint styles.css
Build:   npm run build       # tsc -noEmit -skipLibCheck && esbuild production
Coverage: npm run test:coverage
Live:    npm run test:live   # real-vault tests (manual, not CI)

# Database: not applicable
```

## Solution Strategy

- **Architecture pattern:** a declarative view over a synchronous view-model. `HakobiSettingsTab.getSettingDefinitions()` composes pure **definition builders** (`header`, `general`, `rules`, `auditLog`, `developer`). The builders read only a synchronous `SettingsModel` snapshot and call into a small action surface for side effects.
- **Integration approach:**
  - Every mutation (global setting, rule add/edit/delete, per-device toggle) goes `action → store persist → scheduler hook → model.refresh() → tab.update()`.
  - Control values flow through overridden `getControlValue`/`setControlValue`, backed by a key table that converts display units and calls the existing `main.ts` save wrapper.
- **Justification:**
  - Obsidian requires synchronous, side-effect-free definitions (CON-4).
  - A snapshot keeps counts (`displayValue`) and rule rows available at indexing time.
  - The builder split keeps each file small (Constitution L2 ~300 LOC) and mirrors the in-house Manabi layout.
  - Reusing the tested editors inside a modal minimises behaviour risk.
- **Key decisions:** ADR-1 to ADR-9 below.

## Building Block View

### Components

```mermaid
graph LR
    Main[main.ts wiring] --> Tab[HakobiSettingsTab]
    Main --> Model[SettingsModel]
    Main --> Icon[registerHakobiIcon]
    Tab -->|compose| HeaderDef[definitions/header]
    Tab --> GeneralDef[definitions/general]
    Tab --> RulesDef[definitions/rules]
    Tab --> AuditDef[definitions/auditLog]
    Tab --> DevDef[definitions/developer]
    HeaderDef --> HeaderSection
    GeneralDef --> Values[controlValues key table]
    DevDef --> Values
    RulesDef --> RuleRow[rule row render]
    RulesDef --> EditorModal[RuleEditorModal]
    EditorModal --> ImportEditor[ImportRuleEditor]
    EditorModal --> ExportEditor[ExportRuleEditor]
    RulesDef --> Model
    Values --> Model
    Model --> RuleStore
    Model --> DeviceStore
    Model --> Scheduler
    AuditDef --> AuditLog
```

### Directory Map

**Component**: settings (`src/settings/`)
```
src/settings/
├── SettingsTab.ts                 # MODIFY (rewrite): declarative HakobiSettingsTab; composes builders; get/setControlValue; icon
├── SettingsModel.ts               # NEW: sync snapshot (globalSettings, rules, enablement) + refresh() + mutation actions
├── controlValues.ts               # NEW: key table: display↔stored unit conversion + validate for numeric/toggle keys
├── icon.ts                        # NEW: HAKOBI_ICON_ID + SVG string + registerHakobiIcon()
├── HeaderSection.ts               # MODIFY: render(containerEl) only; drop placeholder-container requirement
├── definitions/
│   ├── context.ts                 # NEW: SettingsContext type (model, actions, refresh(), app, notices, confirm)
│   ├── header.ts                  # NEW: headingless render row, searchable:false
│   ├── general.ts                 # NEW: 4 number controls (no heading)
│   ├── rules.ts                   # NEW: "Rules" group → 2 pages → list per direction (add/delete, render rows)
│   ├── ruleRow.ts                 # NEW: summary/badge text + render callback for one rule (Setting API)
│   ├── auditLog.ts                # NEW: "Audit log" group: Show + Purge render rows (moved from GeneralSubtab)
│   └── developer.ts               # NEW: "Developer" group: debug toggle control (DEBUG_LOGGING_DESC moves here)
├── editor/
│   ├── RuleEditorModal.ts         # NEW: Modal hosting Import/ExportRuleEditor; resolves on Save/Cancel/Escape
│   ├── ImportRuleEditor.ts        # MODIFY: none beyond onDone missing-rule handling
│   └── ExportRuleEditor.ts        # MODIFY: show validation/scope error text like Import
└── subtabs/                       # DELETE: GeneralSubtab.ts, ImportSubtab.ts, ExportSubtab.ts
src/ui/
├── ConfirmModal.ts                # NEW (moved from GeneralSubtab.ts, unchanged behaviour)
└── StatusBar.ts                   # MODIFY: openSettings(): void (no subtab argument)
src/persistence/
├── RuleStore.ts                   # MODIFY (additive): list(): readonly Rule[] (sync, cached)
└── DeviceStore.ts                 # MODIFY (additive): enablementSnapshot(): Promise<Record<RuleId, boolean>>
src/main.ts                        # MODIFY: wire SettingsModel, icon, tab; openSettings without display()
styles.css                         # MODIFY: header inside setting row; delete tab strip, rule card, custom toggle CSS
manifest.json / versions.json / package.json   # MODIFY: minAppVersion 1.13.1, obsidian devDependency 1.14.4, peer >=1.13.1
test/__mocks__/obsidian.ts         # MODIFY: declarative renderer (ported from Manabi), addIcon, ExtraButton, SettingGroup, Modal
test/settings/**                   # MODIFY/NEW: see Test Examples
```

### Interface Specifications

#### Interface Documentation References

```yaml
interfaces:
  - name: "Obsidian declarative settings"
    doc: node_modules/obsidian/obsidian.d.ts (1.14.4): SettingTab L9211-9311, PluginSettingTab L7431-7458, SettingDefinition* L8507-9360
    relevance: CRITICAL
  - name: "Existing editor API"
    doc: src/settings/editor/ImportRuleEditor.ts, ExportRuleEditor.ts (renderForCreate(el, onDone), renderForEdit(el, rule, onDone))
    relevance: HIGH
```

#### Data Storage Changes

None. `data.json` and `device.json` keep their shape and `schemaVersion: 1` (CON-6). Two additive, in-memory read accessors:

```yaml
RuleStore.list(): readonly Rule[]     # returns the cached _rules array (sync)
DeviceStore.enablementSnapshot(): Promise<Readonly<Record<RuleId, boolean>>>   # ensureLoaded + shallow copy
```

#### Internal API Changes

```yaml
HakobiSettingsTab (extends PluginSettingTab):
  constructor(app, plugin, deps: { model: SettingsModel; ctx: SettingsContext; header: HeaderSection })
  icon = HAKOBI_ICON_ID
  getSettingDefinitions(): SettingDefinitionItem[]
      = [ headerItem(ctx), ...generalItems(ctx), rulesGroup(ctx), auditLogGroup(ctx), developerGroup(ctx) ]
  getControlValue(key): unknown          # CONTROL_KEYS[key].toDisplay(model.globalSettings)
  setControlValue(key, value): Promise<void>   # CONTROL_KEYS[key].fromDisplay → ctx.saveGlobalSettings(next) → model.refresh()
  # no display() override

SettingsModel:
  load(): Promise<void>                  # first fill at onload, before addSettingTab
  refresh(): Promise<void>               # re-read caches (sync rules, async enablement), then onChange()
  readonly globalSettings: GlobalSettings
  rules(direction: "import" | "export"): readonly Rule[]
  isEnabled(id: RuleId): boolean         # false when absent (default-deny)
  onChange: () => void                   # set by tab: () => tab.update()
  actions:
    setEnabled(rule, enabled): Promise<void>       # deviceStore.setEnabled → scheduler.onRuleChanged → refresh
    deleteRule(rule): Promise<void>                # ruleStore.remove → deviceStore.removeRule → scheduler.onRuleRemoved → refresh
    afterEditorSave(rule: Rule | undefined): Promise<void>   # rule ? scheduler.onRuleChanged : noop → refresh
    runOnce(rule, dryRun): Promise<void>           # notice + scheduler.runOnce (no refresh)

RuleEditorModal (extends Modal):
  static open(app, direction, editors, rule?): Promise<Rule | undefined>   # resolves once; Escape/close → undefined

StatusBarDeps.openSettings: () => void   # was (subtab: SettingsSubtab) => void

registerHakobiIcon(): void               # addIcon(HAKOBI_ICON_ID, HAKOBI_ICON_SVG)
```

#### Application Data Models

```pseudocode
ENTITY: ControlKey (NEW, src/settings/controlValues.ts)
  FIELDS:
    key: "perFileTimeoutSec" | "auditRetentionDays" | "auditMaxMb" | "stabilityCheckSec" | "debugLogging"
    toDisplay(gs: GlobalSettings): number | boolean
    fromDisplay(gs: GlobalSettings, v): GlobalSettings   # returns next settings object
    validate?(v: number): string | void                 # positive integer rule
  TABLE:
    perFileTimeoutSec  ↔ perFileTimeoutMs   (÷1000 / ×1000)
    auditRetentionDays ↔ auditRetentionDays (identity)
    auditMaxMb         ↔ auditMaxBytes      (÷1024² / ×1024²)
    stabilityCheckSec  ↔ stabilityCheckMs   (÷1000 / ×1000)
    debugLogging       ↔ debugLogging       (identity, toggle, no validate)

ENTITY: GlobalSettings, Rule, ImportRule, ExportRule (UNCHANGED, src/types/index.ts, src/domain/rule.ts)
```

#### Integration Points

```yaml
# Inter-Component Communication
- from: definitions/* (callbacks)
  to: SettingsModel.actions
  protocol: direct async calls
  data_flow: "user intent → persist → scheduler hook → refresh → tab.update()"

- from: SettingsModel
  to: RuleStore / DeviceStore / Scheduler
  protocol: existing public methods + 2 additive accessors
  data_flow: "unchanged persistence; scheduler gets onRuleChanged/onRuleRemoved/runOnce as today"

- from: SettingsTab.setControlValue
  to: main.ts saveGlobalSettings wrapper (passed via SettingsContext)
  data_flow: "this.globalSettings = s; ruleStore.saveGlobalSettings(s); rotation.checkAndRotate(...) best-effort"

# External System Integration: none
```

### Implementation Examples

#### Example: Brand header row (render row returning undefined)

**Why this example**: CON-5 (crash on a non-undefined return) and the duplicate-on-re-render pitfall.

```typescript
// src/settings/definitions/header.ts
export function headerItem(header: HeaderSection): SettingDefinitionItem {
  return {
    name: "Hakobi",
    searchable: false,
    render: (setting) => {
      // Block body: never return the Setting (CON-5).
      setting.settingEl.empty();                       // wipe stale header from a previous render
      setting.settingEl.addClass("hakobi-settings-header");
      header.render(setting.settingEl);
    },
  };
}
```

#### Example: Unit-converting control with inline validation

```typescript
// src/settings/controlValues.ts (excerpt)
const positiveInteger = (v: number): string | void =>
  Number.isInteger(v) && v > 0 ? undefined : "Enter a whole number greater than 0.";

export const CONTROL_KEYS = {
  perFileTimeoutSec: {
    toDisplay: (gs) => gs.perFileTimeoutMs / 1000,
    fromDisplay: (gs, v: number) => ({ ...gs, perFileTimeoutMs: v * 1000 }),
    validate: positiveInteger,
  },
  // auditRetentionDays, auditMaxMb (×1024²), stabilityCheckSec, debugLogging …
} satisfies Record<ControlKeyName, ControlKey>;

// src/settings/definitions/general.ts (excerpt): no heading, first rows after the header
{ name: "Per-file IO timeout (seconds)",
  desc: "Maximum time allowed for a single file operation before it is abandoned. Default: 10.",
  aliases: ["timeout", "io"],
  control: { type: "number", key: "perFileTimeoutSec", min: 1, step: 1,
             validate: CONTROL_KEYS.perFileTimeoutSec.validate } }
```

`validate` rejecting a value means Obsidian does not call `setControlValue`, so the stored value stays unchanged (PRD F4).

#### Example: Rules page with list, add, delete (traced)

```typescript
// src/settings/definitions/rules.ts (excerpt)
function rulesPage(ctx: SettingsContext, direction: "import" | "export"): SettingDefinitionPage {
  const rules = ctx.model.rules(direction);               // snapshot captured for this build
  const label = direction === "import" ? "Import rules" : "Export rules";
  return {
    type: "page",
    name: label,
    desc: direction === "import" ? IMPORT_PAGE_DESC : EXPORT_PAGE_DESC,
    displayValue: () => countLabel(ctx.model.rules(direction).length),   // "No rules" / "1 rule" / "3 rules"
    items: [{
      type: "list",
      emptyState: direction === "import" ? IMPORT_EMPTY : EXPORT_EMPTY,
      addItem: { name: direction === "import" ? "Add import rule" : "Add export rule",
                 action: () => { void ctx.openEditor(direction); } },
      onDelete: (index) => { void ctx.confirmDelete(rules[index]); },     // index refers to this build's snapshot
      items: rules.map((rule) => ruleRowItem(ctx, rule)),
    }],
  };
}
```

**Traced walkthrough: delete with two rules.**
1. Snapshot import rules `[A(id a1), B(id b2)]`. The list renders rows A and B; `onDelete` closes over `rules = [A, B]`.
2. The user presses delete on row B, so Obsidian calls `onDelete(1)` and `rules[1]` is B.
3. `confirmDelete(B)` opens ConfirmModal "Delete rule 'B'? This cannot be undone."
4. **Confirm:** `ruleStore.remove("b2")`, then `deviceStore.removeRule("b2")`, then `scheduler.onRuleRemoved("b2")`, then `model.refresh()`, then `tab.update()`. The next build snapshots `[A]` and the page shows "1 rule".
5. **Cancel:** no store call, but still `tab.update()`, so the row Obsidian removed optimistically is restored from the unchanged snapshot.
6. A stale index cannot target the wrong rule. Every `update()` rebuilds both the items and the `onDelete` closure from the same snapshot, and the action resolves to a rule object (with its id), not to an index into live state.

#### Example: Rule row via the Setting API

```typescript
// src/settings/definitions/ruleRow.ts (excerpt)
export function ruleRowItem(ctx: SettingsContext, rule: Rule): SettingDefinition {
  return {
    name: rule.name,
    searchable: false,
    render: (setting) => {
      setting.setName(rule.name).setDesc(ruleDescFragment(rule));   // summary + " · "-joined badges
      setting.addToggle((t) => t.setValue(ctx.model.isEnabled(rule.id))
        .setTooltip("Enabled on this device")
        .onChange((v) => { void ctx.model.actions.setEnabled(rule, v); }));
      setting.addExtraButton((b) => b.setIcon("pencil").setTooltip("Edit")
        .onClick(() => { void ctx.openEditor(rule.direction, rule); }));
      setting.addExtraButton((b) => b.setIcon("play").setTooltip("Run now")
        .onClick(() => { void ctx.model.actions.runOnce(rule, false); }));
      setting.addExtraButton((b) => b.setIcon("flask-conical").setTooltip("Run dry-run")
        .onClick(() => { void ctx.model.actions.runOnce(rule, true); }));
    },
  };
}
```

`ruleSummary(rule)` and `ruleBadges(rule)` are pure functions, moved verbatim from the subtabs (import: `source → destination`; export: per source type; badges `every Nm`, action, onCollision, `flatten`/`mirror`, `dry-run`).

#### Test Examples as Interface Documentation

```typescript
describe("HakobiSettingsTab definitions", () => {
  it("starts with a headingless, unsearchable header render row", () => {
    const [first] = tab.getSettingDefinitions();
    expect(first).toMatchObject({ name: "Hakobi", searchable: false });
    expect("render" in first).toBe(true);
  });

  it("does not override display()", () => {
    expect(Object.prototype.hasOwnProperty.call(HakobiSettingsTab.prototype, "display")).toBe(false);
  });

  it("every render callback returns undefined or a function", () => {
    for (const item of allRenderItems(tab.getSettingDefinitions())) {
      const r = item.render(fakeSetting(), fakeGroup());
      expect(r === undefined || typeof r === "function").toBe(true);
    }
  });

  it("renders exactly one header after navigating to a page and back", async () => {
    const h = await openTab(tab);
    await h.openPage("Import rules"); await h.back(); h.rerender();
    expect(h.root.querySelectorAll(".hakobi-settings-header")).toHaveLength(1);
  });

  it("rejects 0 for the timeout and keeps the stored value", async () => {
    const h = await openTab(tab);
    await h.typeNumber("Per-file IO timeout (seconds)", 0);
    expect(h.errorText("Per-file IO timeout (seconds)")).toMatch(/whole number/);
    expect(saveGlobalSettings).not.toHaveBeenCalled();
  });
});
```

## Runtime View

### Primary Flow

#### Primary Flow: Add an export rule

1. The user opens "Export rules" (page). Obsidian renders the list from the current definitions.
2. The user clicks `+` (`addItem.action`), which calls `ctx.openEditor("export")` and then `RuleEditorModal.open(app, "export", editors)`.
3. The modal renders `exportRuleEditor.renderForCreate(contentEl, onDone)`. The editor validates on every change; Save stays disabled with error text until the rule is valid.
4. On Save, the editor persists (`ruleStore.add`, `deviceStore.markCreatedHere`) and calls `onDone(rule)`. The modal closes and resolves with `rule`.
5. `model.actions.afterEditorSave(rule)` calls `scheduler.onRuleChanged(rule)`, then `model.refresh()`, then `tab.update()`. The list shows the new row and the main-page entry shows "N rules".

```mermaid
sequenceDiagram
    actor User
    participant Obs as Obsidian settings
    participant Tab as HakobiSettingsTab
    participant Modal as RuleEditorModal
    participant Ed as ExportRuleEditor
    participant Model as SettingsModel
    participant Sch as Scheduler
    User->>Obs: click + on Export rules
    Obs->>Tab: addItem.action()
    Tab->>Modal: open("export")
    Modal->>Ed: renderForCreate(contentEl, onDone)
    User->>Ed: fill fields, Save
    Ed->>Ed: ruleStore.add + deviceStore.markCreatedHere
    Ed-->>Modal: onDone(rule)
    Modal-->>Tab: resolve(rule)
    Tab->>Model: afterEditorSave(rule)
    Model->>Sch: onRuleChanged(rule)
    Model->>Model: refresh()
    Model-->>Tab: onChange → update()
    Tab-->>Obs: new definitions
```

#### Secondary Flow: Status-bar click
`StatusBar` click: if the state is `failed`, it becomes `idle`. Then `openSettings()` calls `app.setting?.open()` and `app.setting?.openTabById("miyo-hakobi")`. There is no extra `display()` call; Obsidian renders the definitions once.

### Error Handling

| Error | Where | Handling |
|---|---|---|
| Invalid numeric input | number control `validate` | Inline message; `setControlValue` not called; stored value unchanged |
| Rule invalid / scope violation | editor `revalidate` | Text in `[data-role=scope-error]` for import **and** export; Save disabled |
| Save edit of a rule that no longer exists (synced delete) | editor save path | `ruleStore.getById(id)` missing → transient Notice "This rule no longer exists"; no `update`/`add`; modal closes; `refresh()` |
| Store write fails (add/update/remove/setEnabled/saveGlobalSettings) | action | Error propagates to the action wrapper → `log.error` + transient Notice "Couldn't save settings: {reason}"; `refresh()` restores the UI to persisted state |
| Show audit log fails | auditLog action | Unchanged: "No audit log entries yet" / "Couldn't open audit log: {reason} — file is at: {path}" |
| `app.setting` missing | openSettings | Silent no-op (guarded), as today |
| Modal dismissed by Escape, close button or settings window closing | RuleEditorModal.onClose | Resolves `undefined` exactly once; nothing persisted |

### Complex Logic (if applicable)

**Refresh semantics (`update()` vs `refreshDomState()`).**
- Control changes (numbers, debug toggle) change no structure, so after the save `setControlValue` only refreshes the model. Obsidian re-evaluates predicates itself, and no `update()` runs, so focus stays in the field.
- Structural changes (rule add/edit/delete, per-device toggle, which alters the row's state) call `tab.update()` through `model.onChange`.
- A per-device toggle flip triggers `update()` after its async persist. The toggle already shows the new value, so the re-render is invisible apart from the refreshed `status` marker.

## Deployment View

### Single Application Deployment
- Ships as a normal plugin release (`main.js`, `manifest.json`, `styles.css`). The hanko stays inlined as a data URI; the icon SVG is a string constant in `main.js`.
- `manifest.json` `minAppVersion: "1.13.1"`. `version-bump.mjs` writes `versions.json` from the manifest at release time, so older Obsidian versions keep 0.3.x.
- The release is a `feat:` commit, so semantic-release cuts 0.4.0 (minor, 0.x).

### Multi-Component Coordination (if applicable)
- After merge, set the Kokoro handoff to `status: done` with `status_note` (spec 003, PR number). No other repo changes.

## Cross-Cutting Concepts

### Pattern Documentation

```yaml
# Existing patterns used in this feature
- pattern: Dependency-injected seams (deps objects) for every UI module
  relevance: HIGH
  why: "Same testing style as the current subtabs/editors"
- pattern: main.ts as thin wiring
  relevance: HIGH
  why: "SettingsModel and builders keep logic out of main.ts"

# New patterns created for this feature
- pattern: Definition builders + SettingsContext (in-house Manabi pattern)
  relevance: CRITICAL
  why: "One small file per section; pure functions of (ctx) → items"
- pattern: Synchronous settings view-model refreshed after mutations
  relevance: CRITICAL
  why: "Satisfies CON-4; single place that calls tab.update()"
- pattern: Declarative renderer mock + harness for tests
  relevance: HIGH
  why: "Tests drive real definition paths: pages, lists, render rows, cleanup"
```

### User Interface & UX (if applicable)

**Information architecture:**
- **Main page:** header row, then 4 numeric options (no heading), then the "Rules" group (pages "Import rules" and "Export rules", each with a `displayValue` count), then the "Audit log" group, then the "Developer" group.
- **Rules page:** a list with `+` (add), per-row delete, and rows showing name, summary and badges, a toggle and three icon buttons.
- **Editor:** a modal titled "New import rule" / "Edit import rule" (export likewise), holding today's fields and Save/Update + Cancel.

**Search metadata:**

| Item | searchable | aliases |
|---|---|---|
| Header | false | |
| Per-file IO timeout (seconds) | true | timeout, io |
| Audit retention (days) | true | retention, log, prune |
| Max log size (MB) | true | rotate, rotation, log size |
| Stability-check window (seconds) | true | stable, mtime, wait, timeout |
| Import rules (page) | true | import, inbox, ferry, schedule |
| Export rules (page) | true | export, backup, ferry, schedule |
| Show audit log | true | log, ndjson, open log |
| Purge audit log | true | log, delete log, clear |
| Debug logging | true | verbose, debug, console |
| Rule rows, empty state | false | |

**Could-have:** `status: () => anyDisabledHere(direction) ? 'warning' : null` on each rules page, with the desc hint "Some rules are disabled on this device."

#### UI Visualization Guide

```
┌ Hakobi ─────────────────────────────────────────────────────┐
│ Hakobi v0.4.0 · Marcus · Documentation              [hanko] │
│ Scheduled Vault Import/Export                               │
├─────────────────────────────────────────────────────────────┤
│ Per-file IO timeout (seconds)                       [ 10 ]  │
│ Audit retention (days)                              [ 90 ]  │
│ Max log size (MB)                                   [ 10 ]  │
│ Stability-check window (seconds)                    [  2 ]  │
│ Rules                                                       │
│   Import rules                                  2 rules  ›  │
│   Export rules                                 No rules  ›  │
│ Audit log                                                   │
│   Show audit log                         [Show audit log]   │
│   Purge audit log                   [Purge audit log now]   │
│ Developer                                                   │
│   Debug logging                                     [ ○ ]   │
└─────────────────────────────────────────────────────────────┘

┌ ‹ Import rules ────────────────────────────────────── [+] ┐
│ Downloads inbox                    [●] ✎ ▶ ⚗           🗑   │
│ /Users/me/Downloads → Inbox                                 │
│ every 5m · copy · skip · mirror                             │
│ Voice memos                        [○] ✎ ▶ ⚗           🗑   │
│ …                                                           │
└─────────────────────────────────────────────────────────────┘
```

### System-Wide Patterns
- **Security:** unchanged scope guard at save and run time; no new surface. Header links keep `rel=noopener`; the DOM is built with `createEl` only (no `innerHTML`); the icon SVG is a static constant (no user input).
- **Error handling:** see the Error Handling table. User-facing errors go through `Notices`; logs go through `log.error` and are metadata only.
- **Performance:** definitions are built from in-memory arrays (O(rules)); 50 rules means 50 small objects per `update()`. No I/O in `getSettingDefinitions()`.
- **Logging:** `log.debug` (gated) for settings mutations, e.g. "settings: rule deleted {id}"; no rule paths in non-debug logs beyond what exists today.

### Multi-Component Patterns (if applicable)
Not applicable.

## Architecture Decisions

- [x] ADR-1 Sync snapshot view-model: a new `SettingsModel` holds `globalSettings`, the rules and the per-device enablement map synchronously. It is filled in `onload` before `addSettingTab`, refreshed after every mutation, and calls `tab.update()` via `onChange`. Definitions read only the snapshot.
  - Rationale:
    - Meets CON-4: no I/O in definitions.
    - Counts and rows exist at search-index time.
    - One refresh path, and pure, synchronous definition tests.
  - Trade-offs: the snapshot can lag behind external `data.json` changes (Sync) until the next mutation or reload, the same as today's subtabs, which read at render time. It needs two small additive store accessors.
  - User confirmed: 2026-11-29

- [x] ADR-2 Control values via a key table: override `getControlValue`/`setControlValue`, backed by `CONTROL_KEYS`, which converts display units (s, MB) and validates positive integers. `setControlValue` calls the existing `main.ts` save wrapper (in-memory settings, persist, rotation check). Uses declarative `number` and `toggle` controls.
  - Rationale:
    - Native controls, inline validation (README decision 2026-11-29), searchable rows.
    - The unit conversion lives in one tested table.
    - The save side effects stay where they are.
  - Trade-offs: synthetic keys (`perFileTimeoutSec`) differ from the stored field names; the table is the single mapping.
  - User confirmed: 2026-11-29

- [x] ADR-3 Definition builders + `SettingsContext`: one module per section under `src/settings/definitions/`, each a pure function `(ctx) → SettingDefinitionItem[]`. `SettingsTab` only composes them.
  - Rationale:
    - Small, focused files (Constitution L2).
    - Mirrors in-house Manabi.
    - Each builder is testable in isolation.
  - Trade-offs: more files than one tab class; the context object needs a clear type.
  - User confirmed: 2026-11-29

- [x] ADR-4 Rule rows use the Setting API inside the `list`: `setName`, `setDesc` (summary + badges), `addToggle` (per-device), and `addExtraButton` for Edit, Run now and Run dry-run. Delete uses the list's `onDelete` with ConfirmModal; cancel triggers `update()` to restore the row. The overflow menu, the custom switch and the card CSS are removed.
  - Rationale: native look, no custom CSS. Obsidian clears controls on re-render, so nothing piles up.
  - Trade-offs: badges become desc text rather than styled chips; the visual change has to be documented with new screenshots.
  - User confirmed: 2026-11-29

- [x] ADR-5 Editor modal wraps the existing editors: `RuleEditorModal` renders `ImportRuleEditor`/`ExportRuleEditor` (`renderForCreate`/`renderForEdit`) into `contentEl` and resolves on `onDone` or dismissal. Export gains the same error text as Import, and both editors guard against saving an edit to a rule that no longer exists.
  - Rationale: reuses tested behaviour (validation, scope guard, Browse/Pick, per-type state) and unifies error display.
  - Trade-offs: the editors keep their own Save/Cancel row rather than a modal-native button bar.
  - User confirmed: 2026-11-29

- [x] ADR-6 Status-bar link opens the tab root: `openSettings(): void` calls `app.setting.open()` + `openTabById(manifest.id)` (guarded). The redundant `display(subtab)` call and the `SettingsSubtab`/`SubtabKey` types go away.
  - Rationale: General now sits at the top, and there is no public sub-page navigation API (PRD Won't). This also removes today's double render.
  - Trade-offs: still relies on the untyped `app.setting` (unchanged risk, guarded).
  - User confirmed: 2026-11-29

- [x] ADR-7 Own icon: `src/settings/icon.ts` exports `HAKOBI_ICON_ID = "miyo-hakobi"` and a hand-authored, monochrome `currentColor` SVG glyph (a ferry/boat on a wave line, 100×100 viewBox, Lucide-style stroke). `registerHakobiIcon()` calls `addIcon` in `onload` before `addSettingTab`; the tab sets `this.icon` in its constructor.
  - Rationale: ADR-032 requires an own glyph, and the PNG hanko is unusable as an icon. Lucide-style stroke matches Obsidian's icon set and themes.
  - Trade-offs: a new design asset to maintain; the maintainer can swap the SVG later without code changes.
  - User confirmed: 2026-11-29

- [x] ADR-8 Tests: port Manabi's declarative renderer mock and harness into `test/__mocks__/obsidian.ts` (or a sibling module it re-exports). It must support groups, pages (open/back), lists (add/delete), render rows with cleanup on hide/re-render, `update()`, `refreshDomState()`, `addIcon`, `ExtraButtonComponent` and `Modal`. Definition-shape tests come on top: header first, no `display` override, render return values, search metadata, plus the lint canary.
  - Rationale: exercises real render paths (the duplicate header, the return-value crash) that shape-only tests miss. The code is in-house, so there is no licence issue.
  - Trade-offs: the mock grows by roughly 250-300 LOC; it must be kept in line with Obsidian's behaviour.
  - User confirmed: 2026-11-29

- [x] ADR-9 Versions: `obsidian` becomes devDependency **1.14.4** (exact pin; contains the 1.13.x types); peerDependency `>=1.13.1`; `manifest.json` `minAppVersion` **1.13.1**. Only 1.13.0 and 1.13.1 APIs are used (no `id`, no `secret`).
  - Rationale: the 1.12.3 types lack the API, Constitution L1 requires bounded versions and pinned tooling, and minAppVersion is the README decision.
  - Trade-offs: the types are newer than the minimum, so a 1.14-only API could slip in. A lint/review note guards against that, and `id`/`secret` are absent from the design.
  - User confirmed: 2026-11-29

- [x] ADR-10 Amend spec 001 ADR-10: replace "single tab + 3 manually-rendered subtabs + inline editor (no Modal)" with "declarative tab: header row, general rows, Rules pages with lists, modal rule editor (spec 003)". Update the compliance traceability map (`test/spec/compliance.test.ts` "ADR-10") to the new file set, and update `docs/ai/memory/decisions.md`.
  - Rationale: keeps specs and the compliance test truthful (Constitution: specs trace code).
  - Trade-offs: edits a completed spec. Mark the amendment with a dated note ("Amended 2026-11-29 by spec 003") and a link to spec 003. Also refresh spec 001's UX section and UI visualization guide.
  - User confirmed: 2026-11-29

## Quality Requirements

- **Correctness:** 100% of the controls in the PRD inventory are reachable in the new UI (test per control/action).
- **Lint:** `npm run lint` reports 0 errors and 0 warnings, including `settings-tab/*`.
- **Stability:** 0 duplicate header rows after 3 cycles of page open/back/re-render (test). All render callbacks return `undefined` or a function (test over all items).
- **Performance:** `getSettingDefinitions()` performs no I/O (test with stores that throw on async calls). Building definitions for 50 rules per direction is linear; no timing assertion (perf tests don't gate).
- **Compatibility:** an existing 0.3.0 `data.json` fixture and `device.json` load and display unchanged (test).
- **Test suite:** all existing tests that remain relevant pass; those deleted with the subtabs are replaced by equivalent tests on the new builders.

## Acceptance Criteria

**Main page (PRD F2, F4)**
- [ ] WHEN the tab renders, THE SYSTEM SHALL emit the header render row first, with `searchable: false` and no heading above it.
- [ ] WHEN the tab renders, THE SYSTEM SHALL emit, in order: the 4 number rows, group "Rules" (pages "Import rules", "Export rules"), group "Audit log", group "Developer".
- [ ] WHEN a number value is not a positive integer, THE SYSTEM SHALL return a validation message and SHALL NOT persist.
- [ ] WHEN a valid number is entered, THE SYSTEM SHALL persist the value converted to its stored unit through the main save wrapper.
- [ ] THE SYSTEM SHALL keep `DEBUG_LOGGING_DESC` byte-identical to spec 002.

**Search (PRD F1)**
- [ ] THE SYSTEM SHALL set `aliases` per the search metadata table and `searchable: false` on the header, rule rows and empty state.

**Rules (PRD F5, F6)**
- [ ] WHEN a rules page is built, THE SYSTEM SHALL list exactly the rules of that direction from the model snapshot, with `displayValue` showing the count.
- [ ] WHEN the toggle changes, THE SYSTEM SHALL call `deviceStore.setEnabled`, then `scheduler.onRuleChanged`, then refresh.
- [ ] WHEN delete is confirmed, THE SYSTEM SHALL call `ruleStore.remove`, `deviceStore.removeRule` and `scheduler.onRuleRemoved`, then refresh. WHEN cancelled, THE SYSTEM SHALL change no store and SHALL call `update()`.
- [ ] WHEN the editor resolves with a rule, THE SYSTEM SHALL call `scheduler.onRuleChanged(rule)` and refresh. WHEN it resolves `undefined`, THE SYSTEM SHALL not touch the scheduler.
- [ ] WHILE an export or import rule is invalid, THE SYSTEM SHALL show the error text and keep Save disabled.
- [ ] IF an edited rule no longer exists at save time, THEN THE SYSTEM SHALL show a notice and SHALL NOT create or update a rule.

**Status bar, icon, versions (PRD F3, F7, F9)**
- [ ] WHEN the status bar is clicked, THE SYSTEM SHALL call `open()` + `openTabById("miyo-hakobi")` and SHALL NOT call `display()`.
- [ ] WHEN the plugin loads, THE SYSTEM SHALL call `addIcon(HAKOBI_ICON_ID, …)` before `addSettingTab`, and the tab's `icon` SHALL equal `HAKOBI_ICON_ID`.
- [ ] THE SYSTEM SHALL declare `minAppVersion` 1.13.1 and SHALL NOT override `display()`.

## Risks and Technical Debt

### Known Technical Issues
- `app.setting` is untyped internal API (unchanged risk; guarded).
- The Obsidian docs and d.ts differ on `action`'s signature (`(index)` vs `(el, index)`); the design avoids `action` rows (it uses render rows with buttons).
- `docs/audit-log.md:91` calls the setting "Audit max size (MB)", but the UI says "Max log size (MB)"; fix it during the docs pass.

### Technical Debt
- Dead CSS (`.hakobi-section-label`, `.hakobi-empty-state`) is removed with the tab CSS.
- `ImportRuleEditor` declares an unused `deviceStore.setEnabled` dependency; `ExportRuleEditor`'s `notePathSuggester` is never wired. Leave both as they are (out of scope).
- The mock renderer duplicates some Obsidian behaviour; revisit if Kouzou's plugin template ships a shared one (ADR-032 rollout).

### Implementation Gotchas
- Use a block body for every `render`; `render: (s) => s.addToggle(...)` returns the Setting and crashes page switching (CON-5).
- `settingEl.empty()` before rendering the header; `Setting.clear()` only empties the control element.
- `getSettingDefinitions()` runs inside `addSettingTab()`, so `model.load()` must finish first in `onload`.
- `onDelete` removes the row before the confirm resolves; always `update()` on cancel.
- The two `main.*` tests and the e2e test mock `src/settings/subtabs/GeneralSubtab` to capture save deps; move them to capture `SettingsContext.saveGlobalSettings` (or the tab's `setControlValue`).
- `obsidian` types 1.14.4 include 1.14 APIs; don't use item `id` (CON-3).
- Settings opens in a separate window by default in 1.13+, so use `activeDocument`/`createEl` and never `document`, including in the modal.

## Glossary

### Domain Terms

| Term | Definition | Context |
|------|------------|---------|
| Rule | A named import or export job with a schedule | Shown as a row on the rules pages |
| Per-device enablement | Whether a rule runs on this device; default off for synced rules | Toggle in each rule row |
| Brand header | MiYo header: name, version, author, docs link, tagline, hanko | First row of the tab |

### Technical Terms

| Term | Definition | Context |
|------|------------|---------|
| Declarative settings | Obsidian 1.13+ API where a tab returns setting definitions instead of drawing DOM | Whole spec |
| Definition builder | Pure function returning setting definitions for one section | `src/settings/definitions/` |
| Settings snapshot / model | Synchronous in-memory copy of settings, rules and enablement used to build definitions | ADR-1 |

### API/Interface Terms

| Term | Definition | Context |
|------|------------|---------|
| `getSettingDefinitions()` | Tab method returning `SettingDefinitionItem[]` | ADR-032 |
| `update()` | Rebuilds definitions and re-renders the tab | After structural changes |
| `refreshDomState()` | Re-evaluates `visible`/`disabled` predicates without re-render | Not needed in this design |
| `render` row | Definition whose callback draws a `Setting`; returns cleanup or `undefined` | Header, rule rows, audit buttons |
| `displayValue` | Text shown on a page entry (1.13.1) | Rule counts |
