/**
 * Self-tests for the declarative settings renderer mock: they pin the mock to
 * the documented Obsidian 1.13 host behaviour so later settings-tab tests can
 * trust it (render cleanup timing, CON-5 return value, pages, lists, controls).
 */

import { settingForRow } from "./obsidian";
import { describe, it, expect, vi } from "vitest";
import {
	App,
	Plugin,
	PluginSettingTab,
	openSettingTab,
	openSettingPage,
	settingsBack,
	searchIndex,
	type DefinitionItem,
	type Setting,
} from "./obsidian";

class TestTab extends PluginSettingTab {
	defs: DefinitionItem[] = [];
	override getSettingDefinitions(): DefinitionItem[] {
		return this.defs;
	}
}

function makeTab(
	defs: DefinitionItem[],
	settings: Record<string, unknown> = {},
): { tab: TestTab; plugin: Plugin & { settings: Record<string, unknown> } } {
	const plugin = Object.assign(new Plugin(new App()), { settings });
	const tab = new TestTab(plugin.app, plugin);
	tab.defs = defs;
	return { tab, plugin };
}

function row(tab: PluginSettingTab, name: string): HTMLElement {
	const el = tab.containerEl.querySelector<HTMLElement>(`[data-setting-name="${name}"]`);
	if (!el) throw new Error(`no row ${name}`);
	return el;
}

/** The row's validation message via the real API surface: Setting.errorEl. */
function errorOf(tab: PluginSettingTab, name: string): string {
	return settingForRow(row(tab, name)).errorEl?.textContent ?? "";
}

const names = (tab: PluginSettingTab): string[] =>
	Array.from(tab.containerEl.querySelectorAll("[data-setting-name]")).map((e) => e.getAttribute("data-setting-name") ?? "");

describe("settings renderer mock: structure", () => {
	it("renders top-level rows, groups, pages, lists and tags every row with data-setting-name", () => {
		const onAdd = vi.fn();
		const onDelete = vi.fn();
		const { tab } = makeTab([
			{ name: "Top", desc: "top desc", action: () => {} },
			{ type: "group", heading: "Group A", items: [{ name: "In group", control: { type: "toggle", key: "a" } }] },
			{ type: "page", name: "Sub page", displayValue: () => "3 rules", status: "warning", items: [{ name: "Inside page", action: () => {} }] },
			{ type: "list", heading: "Empty list", emptyState: "Nothing yet", addItem: { name: "Add thing", action: onAdd }, onDelete, items: [] },
			{ type: "list", heading: "Full list", onDelete, items: [{ name: "One", action: () => {} }, { name: "Two", action: () => {} }] },
		]);
		openSettingTab(tab);

		expect(names(tab)).toEqual(["Top", "In group", "Sub page", "One", "Two"]);
		const headings = Array.from(tab.containerEl.querySelectorAll(".setting-group-heading")).map((h) => h.textContent);
		expect(headings).toEqual(["Group A", "Empty list", "Full list"]);
		expect(row(tab, "Top").querySelector(".setting-item-description")?.textContent).toBe("top desc");
		expect(row(tab, "Sub page").querySelector(".setting-page-value")?.textContent).toBe("3 rules");
		expect(row(tab, "Sub page").dataset["status"]).toBe("warning");
		expect(tab.containerEl.querySelector(".setting-list-empty")?.textContent).toBe("Nothing yet");

		tab.containerEl.querySelector<HTMLElement>(".setting-list-add")?.click();
		expect(onAdd).toHaveBeenCalledTimes(1);
		row(tab, "Two").querySelector<HTMLElement>(".setting-list-delete")?.click();
		expect(onDelete).toHaveBeenCalledWith(1);
		expect(row(tab, "Top").querySelector(".setting-list-delete")).toBeNull();
	});

	it("does not run an action row's click when disabled", () => {
		const action = vi.fn();
		const { tab } = makeTab([{ name: "Go", action, disabled: true }]);
		openSettingTab(tab);
		row(tab, "Go").click();
		expect(action).not.toHaveBeenCalled();
	});
});

describe("settings renderer mock: render rows", () => {
	it("passes a Setting and runs the cleanup before re-render, on page navigation and on hide", () => {
		const log: string[] = [];
		const { tab } = makeTab([
			{
				name: "Custom",
				render: (s: Setting) => {
					log.push("render");
					s.controlEl.createSpan({ text: "x" });
					return () => log.push("cleanup");
				},
			},
			{ type: "page", name: "P", items: [] },
		]);
		openSettingTab(tab);
		expect(log).toEqual(["render"]);
		tab.update();
		expect(log).toEqual(["render", "cleanup", "render"]);
		openSettingPage(tab, "P");
		expect(log).toEqual(["render", "cleanup", "render", "cleanup"]);
		settingsBack(tab);
		expect(log).toEqual(["render", "cleanup", "render", "cleanup", "render"]);
		tab.hide();
		expect(log.at(-1)).toBe("cleanup");
		tab.hide();
		expect(log.filter((l) => l === "cleanup")).toHaveLength(3);
	});

	it("accepts a render that returns undefined", () => {
		const { tab } = makeTab([{ name: "Plain", render: () => undefined }]);
		expect(() => openSettingTab(tab)).not.toThrow();
	});

	it.each([
		["a string", "done"],
		["an object", {}],
		["a number", 0],
		["a promise", Promise.resolve()],
	])("throws when render returns %s (CON-5)", (_label, value) => {
		const { tab } = makeTab([{ name: "Bad", render: () => value as never }]);
		expect(() => openSettingTab(tab)).toThrow(/cleanup function or undefined/);
	});

	it("keeps the render row across re-renders and clears only the control element", () => {
		const { tab } = makeTab([
			{ name: "Good", render: (s: Setting) => { s.controlEl.createSpan({ cls: "mine" }); } },
			{ name: "Leaky", render: (s: Setting) => { s.settingEl.createSpan({ cls: "leak" }); } },
		]);
		openSettingTab(tab);
		tab.update();
		tab.update();
		expect(row(tab, "Good").querySelectorAll(".mine")).toHaveLength(1);
		expect(row(tab, "Leaky").querySelectorAll(".leak")).toHaveLength(3);
	});
});

describe("settings renderer mock: controls", () => {
	const numberDef = (validate?: (v: number) => string | void): DefinitionItem => ({
		name: "Count",
		control: { type: "number", key: "count", defaultValue: 5, validate },
	});

	function type(tab: PluginSettingTab, name: string, value: string): void {
		const input = row(tab, name).querySelector("input");
		if (!input) throw new Error("no input");
		input.value = value;
		input.dispatchEvent(new Event("input"));
	}

	it("reads the value through getControlValue, falling back to defaultValue", () => {
		const { tab } = makeTab([numberDef(), { name: "On", control: { type: "toggle", key: "on" } }], { count: 9 });
		const spy = vi.spyOn(tab, "getControlValue");
		openSettingTab(tab);
		expect(spy).toHaveBeenCalledWith("count");
		expect(row(tab, "Count").querySelector("input")?.value).toBe("9");
		const fresh = makeTab([numberDef()]);
		openSettingTab(fresh.tab);
		expect(row(fresh.tab, "Count").querySelector("input")?.value).toBe("5");
	});

	it("calls validate and persists via setControlValue only on success", () => {
		const validate = vi.fn((v: number) => (v < 1 ? "Must be at least 1" : undefined));
		const { tab, plugin } = makeTab([numberDef(validate)]);
		const set = vi.spyOn(tab, "setControlValue");
		openSettingTab(tab);
		validate.mockClear();

		type(tab, "Count", "0");
		expect(validate).toHaveBeenCalledWith(0);
		expect(set).not.toHaveBeenCalled();
		expect(errorOf(tab, "Count")).toBe("Must be at least 1");

		type(tab, "Count", "7");
		expect(set).toHaveBeenCalledWith("count", 7);
		expect(plugin.settings["count"]).toBe(7);
		expect(plugin.saveData).toHaveBeenCalled();
		expect(errorOf(tab, "Count")).toBe("");
	});

	it("marks the row is-invalid while an error shows and clears errorEl when it is cleared", () => {
		const { tab } = makeTab([numberDef((v: number) => (v < 1 ? "Must be at least 1" : undefined))]);
		openSettingTab(tab);
		const el = row(tab, "Count");
		const setting = settingForRow(el);

		type(tab, "Count", "0");
		expect(el.classList.contains("is-invalid")).toBe(true);
		expect(setting.errorEl?.textContent).toBe("Must be at least 1");

		type(tab, "Count", "7");
		expect(el.classList.contains("is-invalid")).toBe(false);
		expect(setting.errorEl?.textContent ?? "").toBe("");
		setting.setErrorMessage(null);
		expect(setting.errorEl).toBeNull();
	});

	it("supports async validate and validates a stored value on mount", async () => {
		const { tab } = makeTab(
			[{ name: "Count", control: { type: "number", key: "count", validate: (v: number) => Promise.resolve(v > 10 ? "Too big" : undefined) } }],
			{ count: 99 },
		);
		openSettingTab(tab);
		await Promise.resolve();
		await Promise.resolve();
		expect(errorOf(tab, "Count")).toBe("Too big");
		expect(tab.getControlValue("count")).toBe(99);
	});

	it("persists toggle changes as booleans", () => {
		const { tab, plugin } = makeTab([{ name: "On", control: { type: "toggle", key: "on" } }]);
		openSettingTab(tab);
		row(tab, "On").querySelector<HTMLElement>("[role=switch]")?.click();
		expect(plugin.settings["on"]).toBe(true);
	});
});

describe("settings renderer mock: navigation and refresh", () => {
	it("opens a page and goes back, rendering only that page's items", () => {
		const { tab } = makeTab([
			{ name: "Root row", action: () => {} },
			{
				type: "page",
				name: "P",
				items: [
					{ name: "Inner", action: () => {} },
					{ type: "page", name: "Deep", items: [{ name: "Deepest", action: () => {} }] },
				],
			},
		]);
		openSettingTab(tab);
		row(tab, "P").click();
		expect(names(tab)).toEqual(["Inner", "Deep"]);
		expect(tab.containerEl.querySelector(".setting-page-title")?.textContent).toBe("P");
		openSettingPage(tab, "Deep");
		expect(names(tab)).toEqual(["Deepest"]);
		settingsBack(tab);
		expect(names(tab)).toEqual(["Inner", "Deep"]);
		settingsBack(tab);
		expect(names(tab)).toEqual(["Root row", "P"]);
		expect(() => openSettingPage(tab, "Nope")).toThrow(/no page/);
	});

	it("update() rebuilds from getSettingDefinitions() and stays on the open page", () => {
		const { tab } = makeTab([{ type: "page", name: "P", items: [{ name: "A", action: () => {} }] }]);
		openSettingTab(tab);
		openSettingPage(tab, "P");
		tab.defs = [{ type: "page", name: "P", items: [{ name: "A", action: () => {} }, { name: "B", action: () => {} }] }];
		expect(names(tab)).toEqual(["A"]);
		tab.update();
		expect(names(tab)).toEqual(["A", "B"]);
		expect(tab.settingItems).toBe(tab.defs);
	});

	it("update() on a tab that is not open does not render", () => {
		const render = vi.fn();
		const { tab } = makeTab([{ name: "R", render }]);
		tab.update();
		expect(render).not.toHaveBeenCalled();
		expect(tab.containerEl.children).toHaveLength(0);
	});

	it("refreshDomState() re-applies visible and disabled without re-rendering", () => {
		let show = false;
		let off = true;
		const render = vi.fn();
		const { tab } = makeTab([
			{ name: "Maybe", visible: () => show, action: () => {} },
			{ name: "Ctl", control: { type: "toggle", key: "c", disabled: () => off } },
			{ name: "R", render },
		]);
		openSettingTab(tab);
		expect(row(tab, "Maybe").hidden).toBe(true);
		expect(row(tab, "Ctl").classList.contains("is-disabled")).toBe(true);
		show = true;
		off = false;
		tab.refreshDomState();
		expect(row(tab, "Maybe").hidden).toBe(false);
		expect(row(tab, "Ctl").classList.contains("is-disabled")).toBe(false);
		expect(render).toHaveBeenCalledTimes(1);
	});
});

describe("settings renderer mock: search index", () => {
	it("returns name and aliases for searchable, visible items", () => {
		const { tab } = makeTab([
			{ name: "Alpha", aliases: ["first"], action: () => {} },
			{ name: "Hidden from search", searchable: false, action: () => {} },
			{ name: "Fn hidden", searchable: () => false, action: () => {} },
			{ name: "Invisible", visible: false, action: () => {} },
			{ type: "group", heading: "G", items: [{ name: "Beta", control: { type: "toggle", key: "b" } }] },
			{ type: "page", name: "P", items: [{ name: "Gamma", action: () => {} }] },
		]);
		expect(searchIndex(tab)).toEqual([
			{ name: "Alpha", aliases: ["first"] },
			{ name: "Beta", aliases: [] },
			{ name: "P", aliases: [] },
			{ name: "Gamma", aliases: [] },
		]);
	});
});
