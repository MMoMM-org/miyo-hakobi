/**
 * Tests for the Rules group: pages, counts, lists, add and the traced delete
 * with confirm/cancel (spec 003, T2.6).
 */

import { describe, it, expect, vi } from "vitest";
import { App, Plugin, PluginSettingTab, type DefinitionItem } from "../../__mocks__/obsidian";
import type { ExportRule, ImportRule, Rule, RuleId, AbsolutePath, VaultRelativePath } from "../../../src/domain/rule";
import type { SettingsContext } from "../../../src/settings/definitions/context";
import { confirmDeleteRule, rulesGroup } from "../../../src/settings/definitions/rules";
import { openTab } from "../harness";

const base = { everyMinutes: 15, action: "copy" as const, onCollision: "skip" as const, flattenOnTarget: false, dryRun: false };
const imp = (id: string, name: string): ImportRule => ({
	...base,
	id: id as RuleId,
	name,
	direction: "import",
	sourcePath: "/src" as AbsolutePath,
	destinationVaultPath: "Inbox" as VaultRelativePath,
});
const exp = (id: string, name: string): ExportRule => ({
	...base,
	id: id as RuleId,
	name,
	direction: "export",
	sourceType: "folder",
	sourceVaultPath: "Notes" as VaultRelativePath,
	destinationPath: "/out" as AbsolutePath,
});

const A = imp("a1", "A");
const B = imp("b2", "B");
const X = exp("x1", "X");

function makeCtx(rules: Rule[], enabled: Record<string, boolean> = {}, confirmResult = true, fail: { refresh?: boolean; confirm?: boolean } = {}) {
	const actions = { deleteRule: vi.fn(async () => {}), setEnabled: vi.fn(async () => {}), runOnce: vi.fn(async () => {}) };
	const refresh = vi.fn(async () => {
		if (fail.refresh) throw new Error("disk");
	});
	const notices = { transient: vi.fn() };
	const confirm = vi.fn((_m: string, _l?: string) => (fail.confirm ? Promise.reject(new Error("modal")) : Promise.resolve(confirmResult)));
	const ctx = {
		model: {
			rules: (d: string) => rules.filter((r) => r.direction === d),
			isEnabled: (id: string) => enabled[id] === true,
			actions,
			refresh,
		},
		confirm,
		notices,
		openEditor: vi.fn(async () => {}),
	} as unknown as SettingsContext;
	ctx.confirmDelete = (r) => confirmDeleteRule(ctx, r);
	return { ctx, actions, refresh, confirm, notices };
}

type Page = Extract<ReturnType<typeof rulesGroup>["items"], unknown[]>[number] & {
	type: "page";
	aliases?: string[];
	displayValue: () => string;
	items: { emptyState: string; addItem: { name: string; action: () => void }; onDelete: (i: number) => void; items: { name: string }[] }[];
};
const pages = (ctx: SettingsContext) => rulesGroup(ctx).items as unknown as Page[];

class RulesTab extends PluginSettingTab {
	private readonly ctx: SettingsContext;
	constructor(app: App, plugin: Plugin, ctx: SettingsContext) {
		super(app, plugin);
		this.ctx = ctx;
	}
	override getSettingDefinitions(): DefinitionItem[] {
		return [rulesGroup(this.ctx) as DefinitionItem];
	}
}

describe("rulesGroup structure", () => {
	it("is headed Rules with Import then Export pages and aliases", () => {
		const { ctx } = makeCtx([]);
		const g = rulesGroup(ctx);
		expect(g.type).toBe("group");
		expect(g.heading).toBe("Rules");
		const [imPage, exPage] = pages(ctx);
		expect(imPage?.name).toBe("Import rules");
		expect(exPage?.name).toBe("Export rules");
		expect(imPage?.aliases).toEqual(["import", "inbox", "ferry", "schedule"]);
		expect(exPage?.aliases).toEqual(["export", "backup", "ferry", "schedule"]);
	});

	it("displayValue shows No rules / 1 rule / N rules", () => {
		const none = pages(makeCtx([]).ctx);
		expect(none[0]?.displayValue()).toBe("No rules");
		const some = pages(makeCtx([A, B, X], { a1: true, b2: true, x1: true }).ctx);
		expect(some[0]?.displayValue()).toBe("2 rules");
		expect(some[1]?.displayValue()).toBe("1 rule");
	});

	it("displayValue adds how many rules are off on this device", () => {
		const [im, ex] = pages(makeCtx([A, B, X], { a1: true }).ctx);
		expect(im?.displayValue()).toBe("2 rules, 1 off");
		expect(ex?.displayValue()).toBe("1 rule, 1 off");
	});

	it("each page holds one list with empty state, add item and rows of its direction", () => {
		const [imPage, exPage] = pages(makeCtx([A, B, X]).ctx);
		const im = imPage?.items;
		expect(im).toHaveLength(1);
		expect(im?.[0]?.emptyState).toBe(
			"Import rules pull files from local folders into your vault on a schedule. Add a rule to ferry your inbox.",
		);
		expect(im?.[0]?.addItem.name).toBe("Add import rule");
		expect(im?.[0]?.items.map((i) => i.name)).toEqual(["A", "B"]);
		const ex = exPage?.items[0];
		expect(ex?.emptyState).toBe(
			"Export rules push files from your vault to local folders on a schedule. Add a rule to start.",
		);
		expect(ex?.addItem.name).toBe("Add export rule");
		expect(ex?.items.map((i) => i.name)).toEqual(["X"]);
	});

	it("addItem.action opens the editor for its direction", () => {
		const { ctx } = makeCtx([]);
		const [imPage, exPage] = pages(ctx);
		imPage?.items[0]?.addItem.action();
		exPage?.items[0]?.addItem.action();
		expect(ctx.openEditor).toHaveBeenNthCalledWith(1, "import");
		expect(ctx.openEditor).toHaveBeenNthCalledWith(2, "export");
	});

	it("sets no warning status: a rule that is off on this device is a choice, not a problem", () => {
		for (const page of pages(makeCtx([A, X]).ctx)) expect(page).not.toHaveProperty("status");
	});
});

describe("delete flow", () => {
	it("onDelete(1) confirms for B, confirm deletes B", async () => {
		const { ctx, actions, refresh, confirm } = makeCtx([A, B]);
		pages(ctx)[0]?.items[0]?.onDelete(1);
		await vi.waitFor(() => expect(actions.deleteRule).toHaveBeenCalledWith(B));
		expect(confirm).toHaveBeenCalledWith("Delete rule 'B'? This cannot be undone.", "Delete");
		expect(refresh).not.toHaveBeenCalled();
	});

	it("cancel via onDelete deletes nothing and refreshes", async () => {
		const { ctx, actions, refresh } = makeCtx([A, B], {}, false);
		pages(ctx)[0]?.items[0]?.onDelete(1);
		await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
		expect(actions.deleteRule).not.toHaveBeenCalled();
	});

	it("an out-of-range index is a no-op", async () => {
		const { ctx, confirm } = makeCtx([A]);
		pages(ctx)[0]?.items[0]?.onDelete(5);
		await new Promise((r) => setTimeout(r, 0));
		expect(confirm).not.toHaveBeenCalled();
	});

	it("rendered: delete on row B confirms and deletes", async () => {
		const { ctx, actions, confirm } = makeCtx([A, B]);
		const app = new App();
		const h = await openTab(new RulesTab(app, new Plugin(app), ctx));
		h.openPage("Import rules");
		await h.flush();
		h.clickDelete("B");
		await h.flush();
		expect(confirm).toHaveBeenCalledWith("Delete rule 'B'? This cannot be undone.", "Delete");
		expect(actions.deleteRule).toHaveBeenCalledWith(B);
	});

	it("rendered: cancel refreshes and does not delete", async () => {
		const { ctx, actions, refresh } = makeCtx([A, B], {}, false);
		const app = new App();
		const h = await openTab(new RulesTab(app, new Plugin(app), ctx));
		h.openPage("Import rules");
		await h.flush();
		h.clickDelete("B");
		await h.flush();
		expect(refresh).toHaveBeenCalledTimes(1);
		expect(actions.deleteRule).not.toHaveBeenCalled();
	});

	it("a rejecting refresh on cancel resolves and shows a notice", async () => {
		const { ctx, notices } = makeCtx([A, B], {}, false, { refresh: true });
		await expect(confirmDeleteRule(ctx, B)).resolves.toBeUndefined();
		expect(notices.transient).toHaveBeenCalledWith("Couldn't refresh settings: disk");
	});

	it("a rejecting confirm counts as cancel: refreshes, resolves, no delete", async () => {
		const { ctx, actions, refresh, notices } = makeCtx([A, B], {}, true, { confirm: true });
		await expect(confirmDeleteRule(ctx, B)).resolves.toBeUndefined();
		expect(actions.deleteRule).not.toHaveBeenCalled();
		expect(refresh).toHaveBeenCalledTimes(1);
		expect(notices.transient).not.toHaveBeenCalled();
	});

	it("rejecting confirm and rejecting refresh still resolve with a notice", async () => {
		const { ctx, notices } = makeCtx([A, B], {}, true, { confirm: true, refresh: true });
		await expect(confirmDeleteRule(ctx, B)).resolves.toBeUndefined();
		expect(notices.transient).toHaveBeenCalledWith("Couldn't refresh settings: disk");
	});
});
