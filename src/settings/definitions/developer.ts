// WHY this file exists:
// The "Developer" group holds the debug-logging toggle. Its description copy is
// fixed by spec 002 and shared with the legacy GeneralSubtab until Phase 3
// removes it, so the string lives here once (single source of truth).

import type { SettingDefinitionGroup } from "obsidian";
import type { SettingsContext } from "./context";

// Copy for the Developer section toggle (spec 002, UX section). Kept verbatim.
export const DEBUG_LOGGING_DESC =
	"Write per-run details to the developer console (off by default). Requires the developer tools Verbose log level. Load events and a daily summary are always written at that level; errors always show.";

export function developerGroup(_ctx: SettingsContext): SettingDefinitionGroup {
	return {
		type: "group",
		heading: "Developer",
		items: [
			{
				name: "Debug logging",
				desc: DEBUG_LOGGING_DESC,
				aliases: ["verbose", "debug", "console"],
				control: { type: "toggle", key: "debugLogging" },
			},
		],
	};
}
