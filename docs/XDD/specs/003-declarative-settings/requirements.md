---
title: "Declarative settings: searchable, native settings tab (Kokoro ADR-032)"
status: approved
version: "1.0"
---

# Product Requirements Document

## Validation Checklist

### CRITICAL GATES (Must Pass)

- [x] All required sections are complete
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Problem statement is specific and measurable
- [x] Every feature has testable acceptance criteria (Gherkin format)
- [x] No contradictions between sections

### QUALITY CHECKS (Should Pass)

- [x] Problem is validated by evidence (not assumptions)
- [x] Context → Problem → Solution flow makes sense
- [x] Every persona has at least one user journey
- [x] All MoSCoW categories addressed (Must/Should/Could/Won't)
- [x] Every metric has corresponding tracking events
- [x] No feature redundancy (check for duplicates)
- [x] No technical implementation details included
- [x] A new team member could understand this PRD

---

## Output Schema

### PRD Status Report

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| specId | string | Yes | Spec identifier (NNN-name format) |
| title | string | Yes | Feature title |
| status | enum: `DRAFT`, `IN_REVIEW`, `COMPLETE` | Yes | Document readiness |
| sections | SectionStatus[] | Yes | Status of each PRD section |
| clarificationsRemaining | number | Yes | Count of `[NEEDS CLARIFICATION]` markers |
| acceptanceCriteria | number | Yes | Total testable acceptance criteria defined |
| openQuestions | string[] | No | Unresolved items requiring stakeholder input |

### SectionStatus

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| name | string | Yes | Section name |
| status | enum: `COMPLETE`, `NEEDS_CLARIFICATION`, `IN_PROGRESS` | Yes | Current state |
| detail | string | No | What clarification is needed or what's in progress |

---

## Product Overview

### Vision
Hakobi's settings look and behave like native Obsidian settings. Every option can be found through Obsidian's settings search, import and export rules live on their own sub-pages, and the familiar MiYo brand header and a Hakobi icon mark the tab as part of the MiYo family.

### Problem Statement
Obsidian 1.13.0 (2026-05-28) made declarative setting definitions the settings API and deprecated hand-drawn settings tabs. Hakobi still draws its tab by hand, which has three consequences today:

1. **Hakobi's settings are invisible to Obsidian's settings search.** Only declaratively defined tabs are indexed. A user who types "audit retention", "debug" or "timeout" into the settings search finds nothing from Hakobi, although all of those options exist.
2. **The tab uses a home-made subtab strip** (General / Import / Export buttons) and inline rule editors that behave differently in Import and Export: Import shows validation errors as text, Export only greys out Save. Neither matches Obsidian's own navigation patterns.
3. **The plugin carries a standing lint warning** (`prefer-setting-definitions`) that the Obsidian community reviewer also runs. The settings sidebar shows Hakobi without an icon of its own.

MiYo Kokoro ADR-032 (accepted 2026-11-27) requires every MiYo plugin to move to declarative settings with a fixed target shape, and it names Hakobi in its rollout.

### Value Proposition
- Users find any Hakobi option the way they find Obsidian's own: by searching.
- One consistent, native layout: general options on top, rules one click away on their own pages, and a single editor that behaves the same for import and export rules.
- Hakobi looks like its MiYo siblings (same brand header, own sidebar icon) and clears a reviewer warning before directory submission.

## User Personas

### Primary Persona: Vault owner who ferries files
- **Demographics:** Obsidian desktop user, any age, moderately technical: comfortable with file paths and schedules, not necessarily a developer.
- **Goals:** Set up and adjust import and export rules quickly, change a global option (timeout, retention) without hunting for it, check or purge the audit log.
- **Pain Points:** Has to remember which subtab holds an option, because searching settings doesn't help. The two editors behave differently (a broken export rule gives no reason why Save is disabled).

### Secondary Personas
**Maintainer / community reviewer**
- **Demographics:** The plugin maintainer, and Obsidian community-directory reviewers running the official lint rules and scorecard.
- **Goals:** A clean scorecard, settings that follow Obsidian's guidelines, behaviour that is easy to test.
- **Pain Points:** A standing deprecation warning, bespoke UI code paths that can't be reasoned about with Obsidian's conventions.

## User Journey Maps

### Primary User Journey: Find and change an option through search
1. **Awareness:** The user wants Hakobi to keep the audit log for longer.
2. **Consideration:** They open Obsidian settings and type "retention" in the settings search instead of browsing plugin tabs.
3. **Adoption:** The result shows Hakobi's "Audit retention (days)" option; clicking it jumps there.
4. **Usage:** They enter a new value. If it is invalid (0, negative, not a whole number), an inline message explains why and nothing is saved; a valid value is saved immediately.
5. **Retention:** Every later change starts from search too; it works for all Hakobi options.

### Secondary User Journeys
**Manage rules on their sub-page**
1. The user opens Hakobi settings. Below the general options, the entries "Import rules" and "Export rules" each show how many rules they hold.
2. They open "Import rules". The page lists each rule with its name, a one-line summary (source → destination) and badges (interval, action, collision handling, flatten/mirror, dry-run), plus an enable switch for this device and buttons to edit, run now and dry-run.
3. They add a rule. A form opens with the same fields as today, including folder pickers. Problems (for example a destination inside the Obsidian config folder) appear as text, and Save becomes available once the rule is valid.
4. They save, and the form closes. The new rule appears in the list, is enabled on this device and gets scheduled.
5. Later they delete a rule from the list. After they confirm, the rule disappears and stops running.

**Open settings from the status bar (all personas)**
1. The status bar shows that a run failed. The user clicks the indicator.
2. Hakobi's settings open at the top (brand header and general options), and the failed indicator is cleared, as it is today.

**Reviewer checks the plugin (secondary persona)**
1. The reviewer runs the official lint rules: no settings-API warnings.
2. They open the settings: native look, own sidebar icon, everything findable by search.

## Feature Requirements

### Must Have Features

#### Feature 1: Searchable Hakobi settings
- **User Story:** As a vault owner, I want Hakobi's options to appear in Obsidian's settings search so that I can change them without remembering where they live.
- **Acceptance Criteria:**
  - [ ] Given Obsidian 1.13.1 or later, When the user searches for the name of any general Hakobi option (for example "Audit retention", "Per-file IO timeout", "Debug logging"), Then that option appears in the results under Hakobi
  - [ ] Given the user searches for a synonym that is not in an option's name (for example "verbose" for debug logging, "log" for the audit log actions, "timeout" for the stability window), When results load, Then the matching Hakobi option appears
  - [ ] Given the user searches for "import rules" or "export rules", When results load, Then the entry for the matching rules page appears
  - [ ] Given any search, When results load, Then neither the brand header nor individual rule rows appear as results

#### Feature 2: Brand header stays first
- **User Story:** As a vault owner, I want the familiar Hakobi header at the top of the tab so that I can see the plugin version and reach the documentation.
- **Acceptance Criteria:**
  - [ ] Given the Hakobi tab is opened, When it renders, Then the first row shows name, version, author (linked when an author URL exists), a "Documentation" link, the tagline and the hanko image, with no heading above it
  - [ ] Given the user opens a rules page and goes back, or closes and reopens settings repeatedly, When the tab renders again, Then exactly one header is shown (no duplicates)
  - [ ] Given the header, When inspected, Then it contains no funding links (unchanged from today)

#### Feature 3: Hakobi sidebar icon
- **User Story:** As a vault owner, I want Hakobi to have its own icon in the settings sidebar so that I can spot it among many plugins.
- **Acceptance Criteria:**
  - [ ] Given Obsidian settings is open, When the user looks at the plugin list in the sidebar, Then Hakobi shows its own glyph instead of a generic one
  - [ ] Given a light or dark theme, When the sidebar renders, Then the glyph follows the theme's text colour

#### Feature 4: General options on top, without the subtab strip
- **User Story:** As a vault owner, I want all general options on the main page, with no extra tab strip, so that the layout matches the rest of Obsidian.
- **Acceptance Criteria:**
  - [ ] Given the tab is opened, When it renders, Then no General / Import / Export button strip is shown
  - [ ] Given the tab is opened, When it renders, Then the four numeric options (per-file IO timeout in seconds, audit retention in days, max log size in MB, stability-check window in seconds) appear directly below the header, without a heading, with today's names, descriptions and defaults
  - [ ] Given the main page, When it renders, Then the order below the general options is: a "Rules" section with two entries, "Import rules" and "Export rules", each opening its own sub-page, then an "Audit log" section ("Show audit log", "Purge audit log"), then a "Developer" section ("Debug logging")
  - [ ] Given the "Import rules" or "Export rules" entry, When the main page renders, Then the entry shows how many rules of that kind exist
  - [ ] Given the user enters 0, a negative number, a decimal or non-numeric text into a numeric option, When the value changes, Then an inline message explains the problem and the stored value is unchanged
  - [ ] Given the user enters a valid whole number, When the value changes, Then it is saved immediately in the displayed unit (seconds/MB), the same as today, and takes effect without a restart
  - [ ] Given "Show audit log" and "Purge audit log", When used, Then they behave exactly as today (open in default app or explain where the file is; purge only after confirmation)
  - [ ] Given "Debug logging", When rendered, Then it is off by default, keeps the exact description defined in spec 002, saves immediately and takes effect live

#### Feature 5: Rules pages (Import rules, Export rules)
- **User Story:** As a vault owner, I want each rule direction on its own page with clear per-rule actions so that I can manage rules at a glance.
- **Acceptance Criteria:**
  - [ ] Given no rules of a direction exist, When its page opens, Then an empty-state message explains what such rules do, and an add action is offered
  - [ ] Given rules exist, When the page opens, Then each rule shows name, summary (as today, per source type for export), badges (interval, action, collision handling, flatten/mirror where applicable, dry-run when set), an enable switch for this device, and Edit, Run now and Run dry-run actions
  - [ ] Given a rule synced from another device, When the page opens, Then its enable switch is off on this device (default-deny, unchanged)
  - [ ] Given the user flips a rule's enable switch, When it changes, Then the state is saved for this device only and the scheduler picks it up without a restart
  - [ ] Given the user chooses Run now or Run dry-run, When triggered, Then a notice confirms the run and the rule runs once in the chosen mode (as today)
  - [ ] Given the user deletes a rule from the list, When they confirm, Then the rule is removed from storage and this device's state, it stops being scheduled, the list and the count on the main page update; When they cancel, Then nothing changes
  - [ ] Given the user navigates back from a rules page, When the main page shows, Then the rule counts are current

#### Feature 6: One rule editor form for add and edit
- **User Story:** As a vault owner, I want adding and editing a rule to work the same way for import and export so that I always know why a rule can't be saved.
- **Acceptance Criteria:**
  - [ ] Given the user chooses add on a rules page, When the editor opens, Then it is a form over the settings with exactly the fields of today's editor for that direction (including the export source types folder / tag / single note, and the Browse / Pick helpers)
  - [ ] Given the user chooses Edit on a rule, When the editor opens, Then all fields are pre-filled with the rule's current values
  - [ ] Given any field makes the rule invalid, or the rule touches a forbidden location (vault root, Obsidian config folder, the plugin's own data folder, a path loop), When the form updates, Then a text message names the problem and Save is unavailable, for import and export alike
  - [ ] Given a valid rule, When the user saves, Then the form closes, the rule is stored, a new rule is enabled on this device, the scheduler picks it up and the list shows it
  - [ ] Given the user cancels or presses Escape, When the form closes, Then nothing is stored and the list is unchanged
  - [ ] Given the user switches an export rule's source type and back, When the form updates, Then previously entered values for each type are kept (as today)

#### Feature 7: Status-bar link still opens Hakobi settings
- **User Story:** As a vault owner, I want clicking the status-bar indicator to open Hakobi's settings so that I can react to a failed run.
- **Acceptance Criteria:**
  - [ ] Given the indicator shows a failure, When the user clicks it, Then the failure state clears and Hakobi's settings open at the top of the tab
  - [ ] Given the settings open from the status bar, When they render, Then the tab renders once (no double render as today)

#### Feature 8: No data migration, no behaviour loss
- **User Story:** As an existing user, I want my rules and options to carry over untouched so that the update is invisible apart from the new layout.
- **Acceptance Criteria:**
  - [ ] Given a vault with existing rules, options and per-device enablement from Hakobi 0.3.x, When the updated plugin loads, Then all rules, options and enable states are shown and behave as before, without any conversion step
  - [ ] Given any option or rule changed in the new UI, When the plugin reloads, Then the change is still there

#### Feature 9: Minimum Obsidian version 1.13.1
- **User Story:** As the maintainer, I want the plugin to require the Obsidian version that has the needed settings features so that users on older versions keep the last compatible release instead of a broken tab.
- **Acceptance Criteria:**
  - [ ] Given a user on Obsidian older than 1.13.1, When they check for plugin updates, Then this release is not offered to them (the last compatible release stays installed)
  - [ ] Given the release, When the official Obsidian lint rules run, Then there are no settings-API warnings

### Should Have Features
- **Documentation follows the new layout:** configuration guide, README and every page that mentions "subtab" describe the main page, the rules pages and the editor form. The settings screenshots are refreshed with real captures; this absorbs issue #28.
- **Spec 001 ADR-10 and the decisions memory are amended:** the subtab layout, the inline editor and the "no modal" stance are replaced by this spec's layout.

### Could Have Features
- A warning marker on the "Import rules" / "Export rules" entry when a rule of that kind is disabled on this device (a hint after syncing a vault to a new device).

### Won't Have (This Phase)
- Opening the Import or Export page directly from the status bar or a command (Obsidian offers no public way to do so).
- Reordering rules (rule order has no effect on scheduling).
- One sub-page per rule.
- An in-app audit log viewer (still opens in the OS default app, per spec 001).
- Support for Obsidian older than 1.13.1, or keeping the old hand-drawn tab as a fallback.
- Any change to rule semantics, scheduling or the stored data format.
- Searching within the rule lists.

## Detailed Feature Specifications

### Feature: Rules pages with the rule editor form (Features 5 and 6)
**Description:** Each rule direction has a page reached from the main tab. The page lists the rules and offers per-rule actions; adding and editing go through one editor form that floats over the settings.

**User Flow:**
1. User opens "Export rules" from the main page.
2. System shows the list (or the empty state) with an add action.
3. User chooses add; system opens the editor form for an export rule with Save unavailable.
4. User picks source type "By tag", enters tags, a destination and an interval; system re-checks the rule on every change and shows the first problem as text.
5. User saves; system stores the rule, enables it on this device, schedules it, closes the form and shows the rule in the list. The count on the main page goes up by one.
6. User flips the rule's switch off; system saves this for this device and the scheduler stops running it here.
7. User deletes the rule and confirms; system removes it everywhere and updates list and count.

**Business Rules:**
- Rule 1: A rule can be saved only when it passes the same validation and scope checks as today. The form shows a message for every failing check, for both directions.
- Rule 2: A new rule is enabled on the device it was created on; on every other device it starts disabled (default-deny, spec 001).
- Rule 3: Delete always asks for confirmation; cancelling changes nothing.
- Rule 4: Every change that adds, removes, renames or re-enables a rule is reflected in the list and the main page count without reopening settings.
- Rule 5: Run now and Run dry-run run the rule once and never change the stored rule.
- Rule 6: Rule rows, the header and the empty state are not part of the settings search.

**Edge Cases:**
- The editor form is open and the rule is deleted on another device and synced in → Expected: saving an edit to a missing rule fails with a notice and does not create a duplicate. The list refreshes to the current state.
- A run is in progress when the user edits the same rule → Expected: the current run finishes with the old definition; the next scheduled run uses the new one (as today).
- Two rules share a name → Expected: both are listed and act independently; actions always target the rule the user clicked.
- The user closes the whole settings window while the form is open → Expected: the form closes without saving.
- Many rules (for example 50 in one direction) → Expected: the page opens without noticeable delay and stays responsive.
- Invalid numeric input in a general option, then the user leaves the field → Expected: the stored value is kept; on the next visit the field shows the stored value.

## Success Metrics

### Key Performance Indicators
Hakobi has no telemetry (MiYo Constitution, Privacy L1), so success is measured at release time, not from usage data.

- **Adoption:** 100% of general options and both rules pages can be found through Obsidian's settings search (checked against the option inventory).
- **Engagement:** Every action available today (4 numeric options, show and purge audit log, debug toggle, add, edit, delete, enable, run, dry-run) remains reachable: 0 removed actions.
- **Quality:** 0 settings-API lint warnings; 0 regressions in the existing settings, scheduler and lifecycle tests (which move along with the code); 0 duplicated header rows after repeated navigation.
- **Business Impact:** ADR-032 rollout for Hakobi completed (Kokoro handoff closed); issue #28 (stale settings screenshot) resolved together with the documentation refresh.

### Tracking Requirements
No runtime tracking (no telemetry by design). Verification happens through the release checks below.

| Event | Properties | Purpose |
|-------|------------|---------|
| Lint run in CI | count of settings-API warnings | Proves the declarative migration is complete (Quality) |
| Automated test run | pass/fail of settings layout, search metadata, editor and deep-link tests | Proves no action was lost (Engagement, Quality) |
| Manual release check in a real vault on Obsidian ≥ 1.13.1 | search hits for each option in the inventory; header count after navigation; sidebar icon in light/dark | Proves findability and native look (Adoption, Quality) |

---

## Constraints and Assumptions

### Constraints
- Target shape is fixed by Kokoro ADR-032: declarative only, brand header as the first row without a heading and out of search, own sidebar icon, general options without a heading, sections with sentence-case headings, sub-pages for large areas, lists for collections, synonyms for search.
- Minimum Obsidian version 1.13.1 (decided 2026-11-29); desktop only (unchanged).
- No new network surface, no telemetry, audit log stays metadata-only (MiYo Constitution).
- Licences: the patterns may be studied, but code from GPL-licensed plugins must not be copied.
- The plugin's stored data format and per-device state must stay compatible with 0.3.x.

### Assumptions
- Hakobi's users run, or are willing to update to, Obsidian 1.13.1 or later. The MiYo user base is small and ADR-032 accepts dropping older versions.
- Obsidian's settings search indexes declarative definitions as documented.
- Obsidian keeps offering a way to open a plugin's settings tab from code (used by the status-bar link today), even without a public way to open a sub-page.
- Users accept a form over the settings instead of the inline editor (decided 2026-11-29; amends spec 001 ADR-10).

## Risks and Mitigations

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| Users on Obsidian < 1.13.1 lose access to new releases | Low | Low | The minimum version blocks the update for them; the last compatible release keeps working. Note it in the changelog. |
| An action is lost in the migration (for example dry-run or the per-device switch) | High | Medium | The inventory of every current control is part of the acceptance criteria; tests cover each action |
| The brand header duplicates or breaks when navigating between pages | Medium | Medium | Acceptance criterion for exactly one header; test that renders repeatedly |
| A crash when switching pages because of an incorrectly built custom row (seen in other plugins) | High | Low | Specific test and review point in the SDD |
| The opening of a plugin tab from code (status-bar link) changes in a future Obsidian release | Medium | Low | Keep a safe fallback (no error if it is unavailable); covered by the status-bar test |
| Documentation and screenshots go stale | Medium | High | "Should" item: documentation refresh in the same release; screenshots captured by the maintainer |

## Open Questions

- [x] Rule editor placement: form over settings (decided 2026-11-29)
- [x] Rule row actions: switch plus icon actions, list delete with confirmation (decided 2026-11-29)
- [x] Minimum Obsidian version: 1.13.1 (decided 2026-11-29)
- [x] Numeric validation: inline message, not saved (decided 2026-11-29)
- [x] Main-page order: "Rules" section directly below the general options, before "Audit log" and "Developer"; it holds two sub-pages, one for import rules and one for export rules (decided 2026-11-29)

---

## Supporting Research

### Competitive Analysis
- **Linter** (MIT, declarative only, min 1.14.4): general rows without a heading first, then groups and sub-pages. Record collections are a sub-page holding a list; add and edit open a form, and every list entry is excluded from search. This is the closest model for Hakobi's rules.
- **Manabi** (MiYo in-house, min 1.15.0): the brand header is the first row with no heading, excluded from search; section builders; the only reusable test pattern for declarative tabs.
- **Notebook Navigator** (GPL-3.0, pattern only): its own sidebar icon registered at load, banner rows that clean up after themselves.
- No other MiYo plugin has migrated yet; ADR-032 lists Hakobi together with Kado and Hashi in the rollout.

### User Research
- Current-state inventory (2026-11-29) of the 7 settings files: 4 numeric options, 2 audit-log actions, the debug toggle and, per rule, the device switch, Edit, Run now, Run dry-run and Delete. Import and Export editors differ in where they open and in how they report errors.
- The status-bar link only ever opens the General area, so moving General to the top keeps its behaviour without any sub-page navigation.

### Market Data
- Obsidian 1.13.0 (2026-05-28) introduced declarative settings and deprecated hand-drawn tabs; 1.13.1 added rule counts and warning markers on sub-page entries; the current desktop release is 1.15.1 (2026-11-12).
- The official lint plugin (eslint-plugin-obsidianmd 0.6.0) flags hand-drawn tabs with `prefer-setting-definitions`; the community reviewer runs the current version.
