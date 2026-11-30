// WHY this file exists:
// The "Rules" group holds one page per direction (Import / Export), each with a
// list of rule rows, an add button and a confirm-then-delete flow. Builders are
// render-free: counts are read lazily from the model snapshot, and
// onDelete resolves the index against the snapshot captured for the same build,
// so a stale index can never target the wrong rule.

import type { SettingDefinitionGroup, SettingDefinitionPage } from "obsidian";
import type { Rule } from "../../domain/rule";
import type { RuleDirection, SettingsContext } from "./context";
import { log } from "../../util/logger";
import { ruleRowItem } from "./ruleRow";

interface DirectionCopy {
	name: string;
	desc: string;
	aliases: string[];
	emptyState: string;
	addLabel: string;
}

const COPY: Record<RuleDirection, DirectionCopy> = {
	import: {
		name: "Import rules",
		desc: "Import rules pull files from local folders into your vault on a schedule.",
		aliases: ["import", "inbox", "ferry", "schedule"],
		emptyState: "Import rules pull files from local folders into your vault on a schedule. Add a rule to ferry your inbox.",
		addLabel: "Add import rule",
	},
	export: {
		name: "Export rules",
		desc: "Export rules push files from your vault to local folders on a schedule.",
		aliases: ["export", "backup", "ferry", "schedule"],
		emptyState: "Export rules push files from your vault to local folders on a schedule. Add a rule to start.",
		addLabel: "Add export rule",
	},
};

// The host's page type has no `aliases`; the search metadata table asks for them.
type PageWithAliases = SettingDefinitionPage & { aliases: string[] };

/**
 * "No rules" / "1 rule" / "N rules", plus ", K off" when K rules are disabled
 * on this device. Deliberately no warning status: off is a per-device choice,
 * and the host's status marker has no tooltip to explain itself.
 */
function countLabel(ctx: SettingsContext, direction: RuleDirection): string {
	const rules = ctx.model.rules(direction);
	if (rules.length === 0) return "No rules";
	const total = rules.length === 1 ? "1 rule" : `${rules.length} rules`;
	const off = rules.filter((r) => !ctx.model.isEnabled(r.id)).length;
	return off === 0 ? total : `${total}, ${off} off`;
}

async function refreshSafely(ctx: SettingsContext): Promise<void> {
	try {
		await ctx.model.refresh();
	} catch (err) {
		log.error("Couldn't refresh settings after cancelled delete", err);
		const reason = err instanceof Error ? err.message : String(err);
		ctx.notices.transient(`Couldn't refresh settings: ${reason}`);
	}
}

/**
 * Confirm, then delete. Cancel (or a failing confirm) refreshes to restore the
 * row the host removed optimistically. Never rejects.
 */
export async function confirmDeleteRule(ctx: SettingsContext, rule: Rule): Promise<void> {
	let ok = false;
	try {
		ok = await ctx.confirm(`Delete rule '${rule.name}'? This cannot be undone.`, "Delete");
	} catch (err) {
		log.error("Delete confirmation failed", err);
	}
	if (ok) {
		await ctx.model.actions.deleteRule(rule);
	} else {
		await refreshSafely(ctx);
	}
}

function rulesPage(ctx: SettingsContext, direction: RuleDirection): PageWithAliases {
	const copy = COPY[direction];
	const rules = ctx.model.rules(direction); // snapshot for this build
	return {
		type: "page",
		name: copy.name,
		desc: copy.desc,
		aliases: copy.aliases,
		displayValue: () => countLabel(ctx, direction),
		items: [
			{
				type: "list",
				emptyState: copy.emptyState,
				addItem: {
					name: copy.addLabel,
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
