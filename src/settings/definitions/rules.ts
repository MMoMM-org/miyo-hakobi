// WHY this file exists:
// The "Rules" group holds one page per direction (Import / Export), each with a
// list of rule rows, an add button and a confirm-then-delete flow. Builders are
// render-free: counts and status are read lazily from the model snapshot, and
// onDelete resolves the index against the snapshot captured for the same build,
// so a stale index can never target the wrong rule.

import type { SettingDefinitionGroup, SettingDefinitionPage } from "obsidian";
import type { Rule } from "../../domain/rule";
import type { RuleDirection, SettingsContext } from "./context";
import { ruleRowItem } from "./ruleRow";

const IMPORT_PAGE_DESC = "Import rules pull files from local folders into your vault on a schedule.";
const EXPORT_PAGE_DESC = "Export rules push files from your vault to local folders on a schedule.";
const IMPORT_EMPTY = `${IMPORT_PAGE_DESC} Add a rule to ferry your inbox.`;
const EXPORT_EMPTY = `${EXPORT_PAGE_DESC} Add a rule to start.`;

// The host's page type has no `aliases`; the search metadata table asks for them.
type PageWithAliases = SettingDefinitionPage & { aliases: string[] };

function countLabel(count: number): string {
	if (count === 0) return "No rules";
	return count === 1 ? "1 rule" : `${count} rules`;
}

/** Confirm, then delete. Cancel refreshes to restore the row the host removed optimistically. */
export async function confirmDeleteRule(ctx: SettingsContext, rule: Rule): Promise<void> {
	const ok = await ctx.confirm(`Delete rule '${rule.name}'? This cannot be undone.`, "Delete");
	if (ok) {
		await ctx.model.actions.deleteRule(rule);
	} else {
		await ctx.model.refresh();
	}
}

function rulesPage(ctx: SettingsContext, direction: RuleDirection): PageWithAliases {
	const isImport = direction === "import";
	const rules = ctx.model.rules(direction); // snapshot for this build
	return {
		type: "page",
		name: isImport ? "Import rules" : "Export rules",
		desc: isImport ? IMPORT_PAGE_DESC : EXPORT_PAGE_DESC,
		aliases: isImport ? ["import", "inbox", "ferry", "schedule"] : ["export", "backup", "ferry", "schedule"],
		displayValue: () => countLabel(ctx.model.rules(direction).length),
		status: () => (ctx.model.rules(direction).some((r) => ctx.model.isEnabled(r.id) === false) ? "warning" : null),
		items: [
			{
				type: "list",
				emptyState: isImport ? IMPORT_EMPTY : EXPORT_EMPTY,
				addItem: {
					name: isImport ? "Add import rule" : "Add export rule",
					action: () => {
						void ctx.openEditor(direction);
					},
				},
				onDelete: (index) => {
					const rule = rules[index];
					if (rule) void ctx.confirmDelete(rule);
				},
				items: rules.map((rule) => ruleRowItem(ctx, rule)),
			},
		],
	};
}

export function rulesGroup(ctx: SettingsContext): SettingDefinitionGroup {
	return {
		type: "group",
		heading: "Rules",
		items: [rulesPage(ctx, "import"), rulesPage(ctx, "export")],
	};
}
