# Configuration Guide

Settings live under **Settings → MiYo Hakobi**. This needs Obsidian 1.13.1 or newer. The page is one scrolling main page with a brand header (plugin identity + hanko seal), the general options, and the **Rules**, **Audit log** and **Developer** groups. Rules are managed on two sub-pages, **Import rules** and **Export rules**; use the back arrow to return to the main page.

For installation, see [Installation](installation.md). For ready-made rule recipes, see [Example Configurations](example-configs.md).

## Main page

<p align="center">
  <img src="../assets/hakobi_general_settings.png" alt="Hakobi settings main page" width="720" />
</p>

The four general options sit at the top. Each validates as you type; an invalid value is not saved.

| Setting | Default | Description |
|---------|---------|-------------|
| Per-file IO timeout (seconds) | `10` | Maximum time allowed for a single file operation before it is abandoned. Applies to every per-file read/write across all rules. Increase for slow paths (NAS, large cloud-sync placeholders). |
| Audit retention (days) | `90` | How many days of audit log entries to keep. Older month-files are pruned at the next rotation check. |
| Max log size (MB) | `10` | Rotate the audit log when the active NDJSON file exceeds this size. |
| Stability-check window (seconds) | `2` | How long a file's `mtime` must stay unchanged before Hakobi picks it up. Prevents picking up half-written files. |

Below them are the **Rules**, **Audit log** and **Developer** groups, described next.

## Rules

The **Rules** group has two entries, **Import rules** and **Export rules**. Each shows a count on the right: `No rules`, `1 rule`, `N rules`, or `N rules, K off` when K rules are disabled on this device. Select an entry to open its page.

### Rules pages

<p align="center">
  <img src="../assets/hakobi_import_with_existing_rule.png" alt="Hakobi Import rules page with a rule" width="720" />
</p>

- **Import rules** pull files from a local folder into a vault folder.
- **Export rules** push vault content (folder, tags or a single note) out to a local folder.

Each page lists its rules. A row shows the rule name, a summary line (`source → destination`) and badges (`every Nm · copy/move · skip/suffix · mirror/flatten`, plus `dry-run` when set). On the right are the per-device toggle and the per-rule buttons. An empty page shows a short hint. Use **Add import rule** / **Add export rule** at the bottom of the list to create a rule.

### Rule editor form

**Add import rule**, **Add export rule** and a rule's **Edit** button open the rule in a modal form, titled `New import rule`, `Edit import rule` and so on. Invalid fields show red text under the form and the **Save** button stays disabled until the rule is valid. **Cancel**, Escape or clicking outside closes the form without saving. When editing an import rule, the save button reads **Update**.

<p align="center">
  <img src="../assets/hakobi_import_rule.png" alt="Hakobi import rule editor" width="720" />
</p>

**Import rule fields**

| Field | Type | Notes |
|-------|------|-------|
| Name | text | Free-form. Shown in command palette pickers and the audit log. |
| Source path | absolute FS path | `~` and `$home` are expanded. **Browse…** opens a folder picker. |
| Destination in vault | vault-relative folder | **Pick** opens a vault folder picker. Cannot be vault root, `.obsidian/`, or Hakobi's own data dir. |
| Run every (minutes) | integer ≥ 1 | The scheduling cadence. Each rule has its own timer. |
| Action | `Copy` \| `Move` | Move deletes the source after a successful write. |
| On collision | `Skip` \| `Add suffix` | `Skip`: leave existing files alone. `Add suffix`: append `-1`, `-2`, … to the new file. |
| Flatten on target | toggle | When on, ignores subdirectories and writes all files into the destination root. |
| Dry run | toggle | Hakobi computes decisions and writes audit entries (`would-write`, `would-skip`, `would-suffix`) without touching files. |

**Export rule fields**

The export form shares Name, Run every (minutes), Action, On collision, Flatten on target and Dry run with the import form. Flatten on target is not shown for the single-note source type. The other fields depend on **Source type**:

| Field | Type | Notes |
|-------|------|-------|
| Source type | `Vault folder` \| `By tag` \| `Single note` | Switches the source fields below. |
| Destination path | absolute FS path | **Browse…** opens a folder picker. |
| Source vault folder | vault-relative | Vault folder source. Recursive; mirrors structure unless **Flatten on target** is on. **Pick** opens a folder picker. |
| Tags | comma-separated | Tag source. Each tag must start with `#`. |
| Tag match | `Any` \| `All` | Tag source. `Any` is a union, `All` an intersection. |
| Source note path | vault-relative | Note source. One note becomes one destination file. |

<p align="center">
  <img src="../assets/hakobi_export_rules_with_rules.png" alt="Hakobi Export rules page with rules" width="720" />
</p>

**Folder source**

<p align="center">
  <img src="../assets/hakobi_export_folder_rule.png" alt="Hakobi export rule form with folder source type" width="720" />
</p>

**Tag source**

<p align="center">
  <img src="../assets/hakobi_export_tag_rule.png" alt="Hakobi export rule form with tag source type" width="720" />
</p>

**Note source**

<p align="center">
  <img src="../assets/hakobi_export_note_rule.png" alt="Hakobi export rule form with note source type" width="720" />
</p>

### Per-rule actions

Each rule row has three icon buttons next to its toggle (hover for the tooltip), plus the list's delete control.

| Control | Effect |
|---------|--------|
| Edit (pencil) | Opens the rule in the editor form. |
| Run now (play) | Starts an immediate run of this rule, ignoring its schedule. No-op if a run is already in flight. |
| Run dry-run (flask) | Same as Run now, but writes `would-*` audit entries instead of touching files. |
| Delete (the list's delete control) | Asks `Delete rule '<name>'? This cannot be undone.` On confirm, removes the rule and its per-device flags. Cancel keeps the rule. |

### Per-device toggle

Every rule row has a toggle with the tooltip **Enabled on this device**. A new rule is enabled on the device where you create it. Rules synced from another device stay off here until you enable them. This is the most likely thing to confuse you about Hakobi; see [Per-device enablement](per-device.md) for the full explanation. A rules entry reading `N rules, K off` means K of its rules are not running on this device.

## Audit log

The **Audit log** group has two buttons:

| Setting | Button | Description |
|---------|--------|-------------|
| Show audit log | **Show audit log** | Opens the **current month's** `YYYY-MM.ndjson` file in your OS default app for `.ndjson`. If there is no file yet, you get the notice `No audit log entries yet`. There is no in-app viewer. |
| Purge audit log | **Purge audit log now** | Deletes every NDJSON file under the audit directory after you confirm `Purge all audit log entries? This cannot be undone.`, then writes a single purge marker entry to a fresh log. See [Audit log](audit-log.md#purging). |

Retention and size options are on the main page. See [Audit log](audit-log.md).

## Developer

| Setting | Default | Description |
|---------|---------|-------------|
| Debug logging | Off | Writes per-run detail to the developer console. Needs the console's **Verbose** level. Load events, the daily summary and errors are always written. See [Debug Logging](debug-logging.md). |

## Status bar indicator

Once at least one rule is enabled, a status-bar indicator (kanji 運) appears in Obsidian's status bar.

| State | Color | Tooltip |
|-------|-------|---------|
| `idle` | neutral | `Hakobi: idle` (or `Hakobi: idle — last run: <summary>`) |
| `running` | accent | `Hakobi: running '<rule name>'…` |
| `failed` | error | `Hakobi: failed — <summary>` (sticky until next successful run, or until you click) |

Clicking the indicator opens Hakobi settings. Clicking while in `failed` also clears the failure marker — your acknowledgement.

## Finding settings

Use the search box at the top of Obsidian's settings. Besides the setting names, Hakobi registers aliases, so these terms also find the right setting:

| Search for | Finds |
|------------|-------|
| `timeout`, `io` | Per-file IO timeout (seconds); `timeout` also finds Stability-check window |
| `retention`, `log`, `prune` | Audit retention (days) |
| `rotate`, `rotation`, `log size` | Max log size (MB) |
| `stable`, `mtime`, `wait` | Stability-check window (seconds) |
| `import`, `inbox`, `ferry`, `schedule` | Import rules |
| `export`, `backup`, `ferry`, `schedule` | Export rules |
| `log`, `ndjson`, `open log` | Show audit log |
| `delete log`, `clear` | Purge audit log |
| `verbose`, `debug`, `console` | Debug logging |

Individual rules are not searchable; open the Import rules or Export rules page instead.

## Next steps

- [Example Configurations](example-configs.md) — common setups
- [How it works](how-it-works.md) — architecture, scheduler, audit log
- [Audit log](audit-log.md) — format, retention, allowlist
- [Per-device enablement](per-device.md) — why your synced rule didn't run
