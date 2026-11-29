// WHY this file exists:
// The audit log group holds the two log actions (show, purge). Behaviour and
// notice texts are unchanged from the former imperative UI; the logic is injected
// via SettingsContext so it is testable without the plugin.

import type { SettingDefinition, SettingDefinitionGroup } from "obsidian";
import type { SettingsContext } from "./context";

async function showAuditLog(ctx: SettingsContext): Promise<void> {
	if (!(await ctx.audit.filePresent())) {
		ctx.notices.transient("No audit log entries yet");
		return;
	}
	const path = ctx.audit.currentMonthPath();
	try {
		await ctx.audit.openInDefaultApp(path);
	} catch (err) {
		const reason = err instanceof Error ? err.message : String(err);
		ctx.notices.transient(`Couldn't open audit log: ${reason} — file is at: ${path}`);
	}
}

async function purgeAuditLog(ctx: SettingsContext): Promise<void> {
	const confirmed = await ctx.confirm("Purge all audit log entries? This cannot be undone.");
	if (!confirmed) return;
	try {
		await ctx.audit.purgeAll();
	} catch (err) {
		const reason = err instanceof Error ? err.message : String(err);
		ctx.notices.transient(`Couldn't purge audit log: ${reason}`);
		return;
	}
	ctx.notices.transient("Audit log purged");
}

export function auditLogGroup(ctx: SettingsContext): SettingDefinitionGroup {
	const items: SettingDefinition[] = [
		{
			name: "Show audit log",
			desc: "Open the current-month audit log file in your default application.",
			aliases: ["log", "ndjson", "open log"],
			// Block bodies: never return the Setting (CON-5).
			render: (setting) => {
				setting.addButton((btn) => {
					btn.setButtonText("Show audit log").onClick(() => {
						void showAuditLog(ctx);
					});
				});
			},
		},
		{
			name: "Purge audit log",
			desc: "Delete all audit log entries. This cannot be undone.",
			aliases: ["log", "delete log", "clear"],
			render: (setting) => {
				setting.addButton((btn) => {
					btn.setButtonText("Purge audit log now").setDestructive().onClick(() => {
						void purgeAuditLog(ctx);
					});
				});
			},
		},
	];
	return { type: "group", heading: "Audit log", items };
}
