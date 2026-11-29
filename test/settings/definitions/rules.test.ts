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

function makeCtx(rules: Rule[], enabled: Record<string, boolean> = {}, confirmResult = true) {
	const actions = { deleteRule: vi.fn(async () => {}), setEnabled: vi.fn(async () => {}), runOnce: vi.fn(async () => {}) };
	const refresh = vi.fn(async () => {});
	const confirm = vi.fn((_m: string, _l?: string) => Promise.resolve(confirmResult));
	const ctx = {
		model: {
			rules: (d: string) => rules.filter((r) => r.direction === d),
			isEnabled: (id: string) => enabled[id] === true,
			actions,
			refresh,
		},
		confirm,
		openEditor: vi.fn(async () => {}),
	} as unknown as SettingsContext;
	ctx.confirmDelete = (r) => confirmDeleteRule(ctx, r);
	return { ctx, actions, refresh, confirm };
}

type Page = Extract<ReturnType<typeof rulesGroup>["items"], unknown[]>[number] & {
	type: "page";
	aliases?: string[];
	displayValue: () => string;
	status: () => "warning" | null;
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
		const some = pages(makeCtx([A, B, X]).ctx);
		expect(some[0]?.displayValue()).toBe("2 rules");
		expect(some[1]?.displayValue()).toBe("1 rule");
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

	it("status is warning when a rule of that direction is disabled here, else null", () => {
		const off = pages(makeCtx([A, X], { x1: true }).ctx);
		expect(off[0]?.status()).toBe("warning");
		expect(off[1]?.status()).toBeNull();
		expect(pages(makeCtx([]).ctx)[0]?.status()).toBeNull();
		expect(pages(makeCtx([A], { a1: true }).ctx)[0]?.status()).toBeNull();
	});
});

describe("delete flow", () => {
	it("onDelete(1) confirms for B, confirm deletes B", async () => {
		const { ctx, actions, refresh, confirm } = makeCtx([A, B]);
		pages(ctx)[0]?.items[0]?.onDelete(1);
		await Promise.resolve();
		await Promise.resolve();
		expect(confirm).toHaveBeenCalledWith("Delete rule 'B'? This cannot be undone.", "Delete");
		await vi.waitFor(() => expect(actions.deleteRule).toHaveBeenCalledWith(B));
		expect(refresh).not.toHaveBeenCalled();
	});

	it("cancel deletes nothing and refreshes", async () => {
		const { ctx, actions, refresh } = makeCtx([A, B], {}, false);
		await confirmDeleteRule(ctx, B);
		expect(actions.deleteRule).not.toHaveBeenCalled();
		expect(refresh).toHaveBeenCalledTimes(1);
	});

	it("an out-of-range index is a no-op", async () => {
		const { ctx, confirm } = makeCtx([A]);
		pages(ctx)[0]?.items[0]?.onDelete(5);
		await Promise.resolve();
		expect(confirm).not.toHaveBeenCalled();
	});

	it("rendered: delete button on row B goes through confirm", async () => {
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
});
