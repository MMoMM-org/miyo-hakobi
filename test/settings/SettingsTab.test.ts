/**
 * Tests for the declarative HakobiSettingsTab (spec 003, T3.1): composition
 * order, icon, no display() override, CON-5 render contract, control value
 * mapping through CONTROL_KEYS, and that building definitions does no I/O.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { App, Plugin, Setting, SettingGroup, makeObsidianEl, type DefinitionItem } from "../__mocks__/obsidian";
import { HakobiSettingsTab } from "../../src/settings/SettingsTab";
import { SettingsModel, type SettingsModelDeps } from "../../src/settings/SettingsModel";
import { HeaderSection } from "../../src/settings/HeaderSection";
import { HAKOBI_ICON_ID } from "../../src/settings/icon";
import { CONTROL_KEYS } from "../../src/settings/controlValues";
import { DEFAULT_GLOBAL_SETTINGS } from "../../src/persistence/RuleStore";
import type { SettingsContext } from "../../src/settings/definitions/context";
import type { GlobalSettings } from "../../src/types/index";
import type { AbsolutePath, ExportRule, ImportRule, Rule, RuleId, VaultRelativePath } from "../../src/domain/rule";
import { openTab } from "./harness";

const base = { everyMinutes: 15, action: "copy" as const, onCollision: "skip" as const, flattenOnTarget: false, dryRun: false };
const IMPORT: ImportRule = {
	...base,
	id: "i1" as RuleId,
	name: "Memos",
	direction: "import",
	sourcePath: "/src" as AbsolutePath,
	destinationVaultPath: "Inbox" as VaultRelativePath,
};
const EXPORT: ExportRule = {
	...base,
	id: "e1" as RuleId,
	name: "Notes out",
	direction: "export",
	sourceType: "folder",
	sourceVaultPath: "Notes" as VaultRelativePath,
	destinationPath: "/out" as AbsolutePath,
};

interface Setup {
	tab: HakobiSettingsTab;
	model: SettingsModel;
	ctx: SettingsContext;
	saveGlobalSettings: ReturnType<typeof vi.fn>;
	notices: { transient: ReturnType<typeof vi.fn> };
	store: { globals: GlobalSettings };
	plugin: Plugin;
}

function setup(opts: { rules?: Rule[]; throwingStores?: boolean; saveFails?: boolean } = {}): Setup {
	const rules = opts.rules ?? [IMPORT, EXPORT];
	const store = { globals: { ...DEFAULT_GLOBAL_SETTINGS } };
	const boom = async (): Promise<never> => {
		throw new Error("I/O during build");
	};
	const notices = { transient: vi.fn() };
	const deps: SettingsModelDeps = {
		ruleStore: { list: () => rules, remove: opts.throwingStores ? boom : vi.fn(async () => []) },
		deviceStore: {
			enablementSnapshot: vi.fn(async () => ({ [IMPORT.id]: true })),
			setEnabled: opts.throwingStores ? boom : vi.fn(async () => {}),
			removeRule: opts.throwingStores ? boom : vi.fn(async () => {}),
		},
		scheduler: {
			onRuleChanged: opts.throwingStores ? boom : vi.fn(async () => {}),
			onRuleRemoved: vi.fn(),
			runOnce: opts.throwingStores ? boom : vi.fn(async () => {}),
		},
		notices,
		getGlobalSettings: () => store.globals,
	};
	const model = new SettingsModel(deps);
	const app = new App();
	const plugin = new Plugin(app);
	Object.assign(plugin.manifest, { id: "miyo-hakobi", name: "MiYo Hakobi", version: "1.2.3", author: "A", authorUrl: "https://example.org" });
	const saveGlobalSettings = vi.fn(async (next: GlobalSettings) => {
		if (opts.saveFails) throw new Error("disk full");
		store.globals = next;
	});
	const ctx: SettingsContext = {
		app: app as never,
		model,
		notices,
		confirm: opts.throwingStores ? boom : vi.fn(async () => true),
		openEditor: opts.throwingStores ? boom : vi.fn(async () => {}),
		confirmDelete: opts.throwingStores ? boom : vi.fn(async () => {}),
		saveGlobalSettings,
		audit: {
			filePresent: opts.throwingStores ? boom : vi.fn(async () => false),
			currentMonthPath: () => "/audit/2026-11.ndjson",
			openInDefaultApp: opts.throwingStores ? boom : vi.fn(async () => {}),
			purgeAll: opts.throwingStores ? boom : vi.fn(async () => {}),
		},
	};
	const header = new HeaderSection({ plugin: plugin as never });
	const tab = new HakobiSettingsTab(app as never, plugin as never, { model, ctx, header });
	return { tab, model, ctx, saveGlobalSettings, notices, store, plugin };
}

function defs(tab: HakobiSettingsTab): DefinitionItem[] {
	return tab.getSettingDefinitions() as unknown as DefinitionItem[];
}

function allItems(items: DefinitionItem[]): DefinitionItem[] {
	return items.flatMap((i) => [i, ...allItems(i.items ?? [])]);
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("HakobiSettingsTab definitions", () => {
	it("composes header, the 4 number rows, Rules, Audit log, Developer in that order", async () => {
		const { tab, model } = setup();
		await model.load();
		const items = defs(tab);
		expect(items).toHaveLength(8);
		expect(items[0]).toMatchObject({ name: "Hakobi", searchable: false });
		expect(items.slice(1, 5).map((i) => i.control?.key)).toEqual([
			"perFileTimeoutSec",
			"auditRetentionDays",
			"auditMaxMb",
			"stabilityCheckSec",
		]);
		expect(items.slice(5).map((i) => [i.type, i.heading])).toEqual([
			["group", "Rules"],
			["group", "Audit log"],
			["group", "Developer"],
		]);
	});

	it("does not override display()", () => {
		expect(Object.prototype.hasOwnProperty.call(HakobiSettingsTab.prototype, "display")).toBe(false);
	});

	it("uses the Hakobi icon", () => {
		expect(setup().tab.icon).toBe(HAKOBI_ICON_ID);
	});

	it("every render callback (including pages and lists) returns undefined or a function", async () => {
		const { tab, model } = setup();
		await model.load();
		const renders = allItems(defs(tab)).filter((i) => typeof i.render === "function");
		// header + 2 audit-log rows + one row per rule
		expect(renders.length).toBeGreaterThanOrEqual(5);
		for (const item of renders) {
			const host = makeObsidianEl("div");
			const r = item.render?.(new Setting(host), new SettingGroup(host));
			expect(r === undefined || typeof r === "function").toBe(true);
		}
	});

	it("builds the definitions with no I/O (stores whose async methods throw)", async () => {
		const { tab, model } = setup({ throwingStores: true });
		await model.load();
		expect(() => defs(tab)).not.toThrow();
		expect(defs(tab)).toHaveLength(8);
	});

	it("detaches model.onChange when the plugin unloads", async () => {
		const { tab, model, plugin } = setup();
		const update = vi.spyOn(tab, "update");
		plugin._runCleanup();
		await model.refresh();
		expect(update).not.toHaveBeenCalled();
	});

	it("registers model.onChange so a model refresh updates the tab", async () => {
		const { tab, model } = setup();
		const update = vi.spyOn(tab, "update");
		await model.refresh();
		expect(update).toHaveBeenCalledTimes(1);
	});

	it("renders without the old subtab strip and with exactly one header", async () => {
		const { tab, model } = setup();
		await model.load();
		const h = await openTab(tab as never);
		expect(h.tab.containerEl.querySelector(".hakobi-tab-bar")).toBeNull();
		expect(h.tab.containerEl.querySelector(".hakobi-tab")).toBeNull();
		expect(h.tab.containerEl.querySelectorAll(".hakobi-settings-header")).toHaveLength(1);
	});
});

describe("HakobiSettingsTab control values", () => {
	it.each(Object.keys(CONTROL_KEYS) as Array<keyof typeof CONTROL_KEYS>)(
		"getControlValue(%s) maps through CONTROL_KEYS",
		async (key) => {
			const { tab, model } = setup();
			await model.load();
			expect(tab.getControlValue(key)).toBe(CONTROL_KEYS[key].toDisplay(model.globalSettings));
		},
	);

	it("getControlValue returns undefined for an unknown key", () => {
		expect(setup().tab.getControlValue("nope")).toBeUndefined();
	});

	it("setControlValue saves the converted settings and syncs the snapshot without update()", async () => {
		const { tab, model, saveGlobalSettings } = setup();
		await model.load();
		const sync = vi.spyOn(model, "syncGlobalSettings");
		const update = vi.spyOn(tab, "update");
		const onChange = vi.spyOn(model, "onChange");
		await tab.setControlValue("perFileTimeoutSec", 30);
		expect(saveGlobalSettings).toHaveBeenCalledWith({ ...DEFAULT_GLOBAL_SETTINGS, perFileTimeoutMs: 30_000 });
		// Synced from the live settings before building the next object, and again after the save.
		expect(sync).toHaveBeenCalledTimes(2);
		const saveAt = saveGlobalSettings.mock.invocationCallOrder[0] ?? 0;
		expect(sync.mock.invocationCallOrder[0]).toBeLessThan(saveAt);
		expect(sync.mock.invocationCallOrder[1]).toBeGreaterThan(saveAt);
		expect(model.globalSettings.perFileTimeoutMs).toBe(30_000);
		expect(tab.getControlValue("perFileTimeoutSec")).toBe(30);
		// Control changes alter no structure: no re-render, so focus stays in the field (SDD).
		expect(update).not.toHaveBeenCalled();
		expect(onChange).not.toHaveBeenCalled();
	});

	it("two overlapping saves of different keys both survive (no lost update)", async () => {
		const { tab, model, saveGlobalSettings, store } = setup();
		await model.load();
		const gates: Array<() => void> = [];
		// Like main's wrapper: the live settings are assigned before the persist await.
		saveGlobalSettings.mockImplementation(async (next: GlobalSettings) => {
			store.globals = next;
			await new Promise<void>((resolve) => gates.push(resolve));
		});
		const first = tab.setControlValue("auditRetentionDays", 7);
		const second = tab.setControlValue("debugLogging", true);
		for (const release of gates) release();
		await Promise.all([first, second]);
		expect(store.globals).toMatchObject({ auditRetentionDays: 7, debugLogging: true });
		expect(model.globalSettings).toMatchObject({ auditRetentionDays: 7, debugLogging: true });
	});

	it("re-syncs the snapshot to the live settings even when the save fails", async () => {
		const { tab, model, saveGlobalSettings, store } = setup();
		await model.load();
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		saveGlobalSettings.mockImplementation(async (next: GlobalSettings) => {
			store.globals = next;
			throw new Error("disk full");
		});
		await tab.setControlValue("auditRetentionDays", 3);
		expect(model.globalSettings).toBe(store.globals);
	});

	it("setControlValue converts the toggle value", async () => {
		const { tab, model, saveGlobalSettings } = setup();
		await model.load();
		await tab.setControlValue("debugLogging", true);
		expect(saveGlobalSettings).toHaveBeenCalledWith({ ...DEFAULT_GLOBAL_SETTINGS, debugLogging: true });
	});

	it("setControlValue with an unknown key logs, saves nothing and does not throw", async () => {
		const { tab, saveGlobalSettings } = setup();
		const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
		await expect(tab.setControlValue("nope", 1)).resolves.toBeUndefined();
		expect(saveGlobalSettings).not.toHaveBeenCalled();
		expect(err).toHaveBeenCalled();
	});

	it("setControlValue reports a failed save with a notice and does not reject", async () => {
		const { tab, model, notices } = setup({ saveFails: true });
		await model.load();
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		await expect(tab.setControlValue("auditRetentionDays", 5)).resolves.toBeUndefined();
		expect(notices.transient).toHaveBeenCalledWith("Couldn't save settings: disk full");
		expect(model.globalSettings.auditRetentionDays).toBe(DEFAULT_GLOBAL_SETTINGS.auditRetentionDays);
	});
});
