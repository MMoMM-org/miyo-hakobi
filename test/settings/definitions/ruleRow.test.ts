/**
 * Tests for the rule row: pure summary/badge formatting (ported from the
 * subtabs) and the rendered row with its toggle and Edit / Run now / Run
 * dry-run buttons (spec 003, T2.5).
 */

import { describe, it, expect, vi } from "vitest";
import { App, Plugin, PluginSettingTab, Setting, type DefinitionItem } from "../../__mocks__/obsidian";
import type { ExportRule, ImportRule, Rule, RuleId, AbsolutePath, VaultRelativePath } from "../../../src/domain/rule";
import type { SettingsContext } from "../../../src/settings/definitions/context";
import { ruleBadges, ruleRowItem, ruleSummary } from "../../../src/settings/definitions/ruleRow";
import { openTab } from "../harness";

const base = {
	everyMinutes: 15,
	action: "copy" as const,
	onCollision: "skip" as const,
	flattenOnTarget: false,
	dryRun: false,
};

const IMPORT: ImportRule = {
	...base,
	id: "i1" as RuleId,
	name: "Memos",
	direction: "import",
	sourcePath: "/src/memos" as AbsolutePath,
	destinationVaultPath: "Inbox" as VaultRelativePath,
};
const FOLDER: ExportRule = {
	...base,
	id: "f1" as RuleId,
	name: "Folder",
	direction: "export",
	sourceType: "folder",
	sourceVaultPath: "Notes" as VaultRelativePath,
	destinationPath: "/out" as AbsolutePath,
};
const TAG: ExportRule = {
	...base,
	id: "t1" as RuleId,
	name: "Tagged",
	direction: "export",
	sourceType: "tag",
	tags: ["a", "b"],
	tagMatch: "all",
	destinationPath: "/out" as AbsolutePath,
};
const NOTE: ExportRule = {
	...base,
	id: "n1" as RuleId,
	name: "Note",
	direction: "export",
	sourceType: "note",
	sourceVaultNotePath: "Notes/x.md" as VaultRelativePath,
	destinationPath: "/out" as AbsolutePath,
};

describe("ruleSummary", () => {
	it("import: source → destination", () => {
		expect(ruleSummary(IMPORT)).toBe("/src/memos → Inbox");
	});
	it("export folder / tag / note variants", () => {
		expect(ruleSummary(FOLDER)).toBe("Notes → /out");
		expect(ruleSummary(TAG)).toBe("[a, b] (all) → /out");
		expect(ruleSummary(NOTE)).toBe("Notes/x.md → /out");
	});
});

describe("ruleBadges", () => {
	it("import always carries every/action/collision and mirror or flatten", () => {
		expect(ruleBadges(IMPORT)).toEqual(["every 15m", "copy", "skip", "mirror"]);
		expect(ruleBadges({ ...IMPORT, flattenOnTarget: true })).toContain("flatten");
	});
	it("export adds flatten only when true and only for folder and tag", () => {
		expect(ruleBadges(FOLDER)).toEqual(["every 15m", "copy", "skip"]);
		expect(ruleBadges({ ...FOLDER, flattenOnTarget: true })).toContain("flatten");
		expect(ruleBadges({ ...TAG, flattenOnTarget: true })).toContain("flatten");
		expect(ruleBadges({ ...NOTE, flattenOnTarget: true })).not.toContain("flatten");
	});
	it("adds dry-run last when set", () => {
		expect(ruleBadges({ ...FOLDER, dryRun: true }).at(-1)).toBe("dry-run");
	});
});

class RowTab extends PluginSettingTab {
	items: DefinitionItem[];
	constructor(app: App, plugin: Plugin, items: DefinitionItem[]) {
		super(app, plugin);
		this.items = items;
	}
	override getSettingDefinitions(): DefinitionItem[] {
		return this.items;
	}
}

function setup(rule: Rule, enabled: Record<string, boolean> = {}) {
	const actions = { setEnabled: vi.fn(async () => {}), runOnce: vi.fn(async () => {}) };
	const ctx = {
		model: { isEnabled: (id: string) => enabled[id] === true, actions },
		openEditor: vi.fn(async () => {}),
	} as unknown as SettingsContext;
	const item = ruleRowItem(ctx, rule);
	const app = new App();
	const tab = new RowTab(app, new Plugin(app), [item as DefinitionItem]);
	return { ctx, actions, item, tab };
}

const buttons = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>(".extra-setting-button"));
const button = (el: HTMLElement, label: string) => {
	const b = buttons(el).find((x) => x.getAttribute("aria-label") === label);
	if (!b) throw new Error(`no ${label}`);
	return b;
};

describe("ruleRowItem", () => {
	it("is unsearchable and render returns undefined", () => {
		const { item, tab } = setup(IMPORT);
		expect(item.name).toBe("Memos");
		expect(item.searchable).toBe(false);
		expect(item.render?.(new Setting(tab.containerEl))).toBeUndefined();
	});

	it("shows name, summary and badges joined with ' · '", async () => {
		const { tab } = setup({ ...FOLDER, dryRun: true });
		const h = await openTab(tab);
		const el = h.row("Folder");
		expect(el.querySelector(".hakobi-rule-summary")?.textContent).toBe("Notes → /out");
		expect(el.querySelector(".hakobi-rule-badges")?.textContent).toBe("every 15m · copy · skip · dry-run");
	});

	it("toggle reflects model.isEnabled (absent is off) and flip calls setEnabled", async () => {
		const off = setup(IMPORT);
		const h = await openTab(off.tab);
		const toggle = h.row("Memos").querySelector<HTMLElement>("[role=switch]");
		expect(toggle?.getAttribute("aria-checked")).toBe("false");
		expect(toggle?.getAttribute("aria-label")).toBe("Enabled on this device");
		toggle?.click();
		expect(off.actions.setEnabled).toHaveBeenCalledWith(IMPORT, true);

		const on = setup(IMPORT, { i1: true });
		const h2 = await openTab(on.tab);
		expect(h2.row("Memos").querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
	});

	it("Edit / Run now / Run dry-run buttons call the context", async () => {
		const { ctx, actions, tab } = setup(TAG);
		const el = (await openTab(tab)).row("Tagged");
		expect(buttons(el).map((b) => b.getAttribute("data-icon"))).toEqual(["pencil", "play", "flask-conical"]);
		button(el, "Edit").click();
		button(el, "Run now").click();
		button(el, "Run dry-run").click();
		expect(ctx.openEditor).toHaveBeenCalledWith("export", TAG);
		expect(actions.runOnce).toHaveBeenNthCalledWith(1, TAG, false);
		expect(actions.runOnce).toHaveBeenNthCalledWith(2, TAG, true);
	});

	it("a re-render shows the toggle and 3 buttons exactly once", async () => {
		const { tab } = setup(IMPORT);
		const h = await openTab(tab);
		for (let i = 0; i < 3; i++) {
			tab.update();
			await h.flush();
		}
		const el = h.row("Memos");
		expect(el.querySelectorAll("[role=switch]")).toHaveLength(1);
		expect(buttons(el)).toHaveLength(3);
	});
});
