// WHY this file exists:
// One rule is one declarative render row: name, a summary + badge description,
// a per-device enable toggle and Edit / Run now / Run dry-run buttons. The
// summary and badge formatting are pure so they are testable without a DOM.

import type { SettingDefinitionItem } from "obsidian";
import { assertNever, type Rule } from "../../domain/rule";
import type { SettingsContext } from "./context";

export function ruleSummary(rule: Rule): string {
	if (rule.direction === "import") {
		return `${rule.sourcePath} → ${rule.destinationVaultPath}`;
	}
	switch (rule.sourceType) {
		case "folder":
			return `${rule.sourceVaultPath} → ${rule.destinationPath}`;
		case "tag":
			return `[${rule.tags.join(", ")}] (${rule.tagMatch}) → ${rule.destinationPath}`;
		case "note":
			return `${rule.sourceVaultNotePath} → ${rule.destinationPath}`;
		default:
			return assertNever(rule);
	}
}

export function ruleBadges(rule: Rule): string[] {
	const badges = [`every ${rule.everyMinutes}m`, rule.action, rule.onCollision];
	if (rule.direction === "import") {
		badges.push(rule.flattenOnTarget ? "flatten" : "mirror");
	} else if (rule.sourceType !== "note" && rule.flattenOnTarget) {
		badges.push("flatten");
	}
	if (rule.dryRun) badges.push("dry-run");
	return badges;
}

export function ruleRowItem(ctx: SettingsContext, rule: Rule): SettingDefinitionItem {
	return {
		name: rule.name,
		searchable: false,
		// Block body: never return the Setting (CON-5, crashes 1.13 page switching).
		render: (setting) => {
			// A render row's Setting survives re-renders; drop old controls first.
			setting.clear();
			setting.setName(rule.name).setDesc(
				createFragment((frag) => {
					frag.createDiv({ cls: "hakobi-rule-summary", text: ruleSummary(rule) });
					frag.createDiv({ cls: "hakobi-rule-badges", text: ruleBadges(rule).join(" · ") });
				}),
			);
			setting.addToggle((t) =>
				t.setValue(ctx.model.isEnabled(rule.id)).setTooltip("Enabled on this device").onChange((v) => {
					void ctx.model.actions.setEnabled(rule, v);
				}),
			);
			setting.addExtraButton((b) =>
				b.setIcon("pencil").setTooltip("Edit").onClick(() => {
					void ctx.openEditor(rule.direction, rule);
				}),
			);
			setting.addExtraButton((b) =>
				b.setIcon("play").setTooltip("Run now").onClick(() => {
					void ctx.model.actions.runOnce(rule, false);
				}),
			);
			setting.addExtraButton((b) =>
				b.setIcon("flask-conical").setTooltip("Run dry-run").onClick(() => {
					void ctx.model.actions.runOnce(rule, true);
				}),
			);
		},
	};
}
