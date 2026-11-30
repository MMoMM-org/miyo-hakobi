// WHY this file exists:
// The four global number options sit at the top of the settings tab, without a
// group heading. Each edits a display unit (seconds, MB) and validates inline
// through the shared CONTROL_KEYS table, so an invalid value is never saved.

import type { SettingDefinitionItem } from "obsidian";
import { CONTROL_KEYS } from "../controlValues";
import type { SettingsContext } from "./context";

export function generalItems(_ctx: SettingsContext): SettingDefinitionItem[] {
	return [
		{
			name: "Per-file IO timeout (seconds)",
			desc: "Maximum time allowed for a single file operation before it is abandoned. Default: 10.",
			aliases: ["timeout", "io"],
			control: { type: "number", key: "perFileTimeoutSec", min: 1, step: 1, validate: CONTROL_KEYS.perFileTimeoutSec.validate },
		},
		{
			name: "Audit retention (days)",
			desc: "How many days of audit log entries to keep. Older month-files are pruned on the next run. Default: 90.",
			aliases: ["retention", "log", "prune"],
			control: { type: "number", key: "auditRetentionDays", min: 1, step: 1, validate: CONTROL_KEYS.auditRetentionDays.validate },
		},
		{
			name: "Max log size (MB)",
			desc: "Rotate the audit log when the active NDJSON file exceeds this size. Default: 10.",
			aliases: ["rotate", "rotation", "log size"],
			control: { type: "number", key: "auditMaxMb", min: 1, step: 1, validate: CONTROL_KEYS.auditMaxMb.validate },
		},
		{
			name: "Stability-check window (seconds)",
			desc: "How long a file's mtime must be stable before it is considered safe to copy. Default: 2.",
			aliases: ["stable", "mtime", "wait", "timeout"],
			control: { type: "number", key: "stabilityCheckSec", min: 1, step: 1, validate: CONTROL_KEYS.stabilityCheckSec.validate },
		},
	];
}
