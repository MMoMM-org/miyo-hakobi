/**
 * settings.e2e.test.ts — end-to-end checks of the declarative settings tab
 * inside a really loaded HakobiPlugin (spec 003, T3.4).
 *
 * WHY this file exists:
 * The builder and model tests prove each piece alone. This file runs the real
 * main.ts onload against the mock host with a 0.3.0-shaped data.json and
 * device.json, then drives the registered tab the way a user does: read the
 * migrated values, search, add / edit / toggle / delete a rule through the real
 * RuleEditorModal + ExportRuleEditor + ConfirmModal, navigate pages, click the
 * status bar and flip debug logging. One check per PRD Must feature (F1-F8).
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { App, Notice, Plugin, searchIndex, openSettingTab, type PluginSettingTab } from "../__mocks__/obsidian";
import { openTab, type Harness } from "./harness";
import { Scheduler } from "../../src/scheduler/Scheduler";
import { RuleEditorModal } from "../../src/settings/editor/RuleEditorModal";
import { ConfirmModal } from "../../src/ui/ConfirmModal";
import { log, setDebugSource } from "../../src/util/logger";

const FIXTURE_DIR = join(__dirname, "..", "fixtures", "settings-0.3.0");
const PLUGIN_DIR = ".obsidian/plugins/miyo-hakobi";
const DEVICE_PATH = `${PLUGIN_DIR}/device.json`;

/** A 0.3.0 data.json with no rules and default settings (an empty object would trigger the v1 migration write). */
const EMPTY_DATA = { schemaVersion: 1, rules: [], globalSettings: {} };

const fixture = (name: string): string => readFileSync(join(FIXTURE_DIR, name), "utf8");

type HakobiPlugin = InstanceType<typeof import("../../src/main").default> & Plugin;

interface Loaded {
	plugin: HakobiPlugin;
	app: App;
	tab: PluginSettingTab;
	/** In-memory vault adapter files (vault-relative path → content). */
	files: Map<string, string>;
	write: ReturnType<typeof vi.fn>;
	setting: { open: ReturnType<typeof vi.fn>; openTabById: ReturnType<typeof vi.fn> };
}

const loaded: Loaded[] = [];

/** Loads the real plugin with the given data.json content and device.json file (if any). */
async function loadPlugin(opts: { data: unknown; deviceJson?: string }): Promise<Loaded> {
	const { default: Hakobi } = await import("../../src/main");
	const app = new App();
	const files = new Map<string, string>();
	if (opts.deviceJson !== undefined) files.set(DEVICE_PATH, opts.deviceJson);
	const adapter = app.vault.adapter as unknown as Record<string, unknown>;
	adapter["getFullPath"] = vi.fn((rel: string) => `/vault/${rel}`);
	adapter["exists"] = vi.fn(async (p: string) => files.has(p));
	adapter["read"] = vi.fn(async (p: string) => {
		const content = files.get(p);
		if (content === undefined) throw new Error(`ENOENT ${p}`);
		return content;
	});
	const write = vi.fn(async (p: string, d: string) => {
		files.set(p, d);
	});
	adapter["write"] = write;
	const setting = { open: vi.fn(), openTabById: vi.fn() };
	(app as unknown as Record<string, unknown>)["setting"] = setting;

	const plugin = new Hakobi(app as never, { id: "miyo-hakobi" } as never) as HakobiPlugin;
	Object.assign(plugin.manifest, { id: "miyo-hakobi", name: "MiYo Hakobi", version: "9.9.9", dir: PLUGIN_DIR });
	// Deep copy per load, like Obsidian parsing data.json from disk.
	const raw = JSON.stringify(opts.data);
	plugin.loadData = vi.fn(async () => JSON.parse(raw) as unknown) as unknown as typeof plugin.loadData;
	await plugin.onload();
	const tab = (plugin.addSettingTab as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0] as PluginSettingTab;
	const result: Loaded = { plugin, app, tab, files, write, setting };
	loaded.push(result);
	return result;
}

const loadFixture = (): Promise<Loaded> =>
	loadPlugin({ data: JSON.parse(fixture("data.json")), deviceJson: fixture("device.json") });

const inputOf = (row: HTMLElement): HTMLInputElement => {
	const input = row.querySelector("input");
	if (!input) throw new Error("row has no input");
	return input;
};

const toggleOf = (row: HTMLElement): HTMLElement => {
	const toggle = row.querySelector<HTMLElement>('[role="switch"]');
	if (!toggle) throw new Error("row has no toggle");
	return toggle;
};

const isOn = (row: HTMLElement): boolean => toggleOf(row).getAttribute("aria-checked") === "true";

const pageValue = (row: HTMLElement): string => row.querySelector(".setting-page-value")?.textContent ?? "";

const hasRow = (h: Harness, name: string): boolean => {
	try {
		h.row(name);
		return true;
	} catch {
		return false;
	}
};

/** The data.json payloads the plugin handed to saveData, in call order. */
const saveCalls = (l: Loaded): unknown[] => (l.plugin.saveData as unknown as { mock: { calls: unknown[][] } }).mock.calls.map((c) => c[0]);

const deviceState = (l: Loaded): { ruleEnablement: Record<string, boolean> } =>
	JSON.parse(l.files.get(DEVICE_PATH) ?? "{}") as { ruleEnablement: Record<string, boolean> };

/** A named form row inside a modal's content element. */
function formRow(modal: { contentEl: HTMLElement }, name: string): HTMLElement {
	const el = modal.contentEl.querySelector<HTMLElement>(`[data-setting-name="${name}"]`);
	if (!el) throw new Error(`modal has no row ${name}`);
	return el;
}

function typeInto(input: HTMLInputElement | HTMLSelectElement, value: string, event: "input" | "change" = "input"): void {
	input.value = value;
	input.dispatchEvent(new Event(event));
}

function buttonIn(root: HTMLElement, text: string): HTMLButtonElement {
	const btn = Array.from(root.querySelectorAll("button")).find((b) => b.textContent === text);
	if (!btn) throw new Error(`no button ${text}`);
	return btn;
}

/** The most recent instance a prototype `show` spy was invoked on. */
function lastInstance<T>(spy: { mock: { contexts: unknown[] } }): T {
	const instance = spy.mock.contexts.at(-1);
	if (instance === undefined) throw new Error("modal was not opened");
	return instance as T;
}

describe("declarative settings, end to end (spec 003)", () => {
	let debugSpy: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		Notice._reset();
		debugSpy = vi.spyOn(console, "debug").mockImplementation(() => undefined);
		// The 3 s initial run would execute real runners; it is not under test here.
		vi.spyOn(Scheduler.prototype, "runInitialRun").mockResolvedValue(undefined);
	});

	afterEach(() => {
		for (const l of loaded.splice(0)) {
			l.plugin.onunload();
			l.plugin._runCleanup();
		}
		setDebugSource(null);
		vi.restoreAllMocks();
	});

	describe("compatibility with 0.3.0 data (F8)", () => {
		it("writes nothing while loading", async () => {
			const l = await loadFixture();
			expect(l.plugin.saveData).not.toHaveBeenCalled();
			expect(l.write).not.toHaveBeenCalled();
			expect(l.files.get(DEVICE_PATH)).toBe(fixture("device.json"));
		});

		it("shows the stored global settings in display units", async () => {
			const l = await loadFixture();
			const h = await openTab(l.tab);
			expect(inputOf(h.row("Per-file IO timeout (seconds)")).value).toBe("30");
			expect(inputOf(h.row("Audit retention (days)")).value).toBe("30");
			expect(inputOf(h.row("Max log size (MB)")).value).toBe("5");
			expect(inputOf(h.row("Stability-check window (seconds)")).value).toBe("5");
			expect(isOn(h.row("Debug logging"))).toBe(true);
			for (const name of ["Per-file IO timeout (seconds)", "Audit retention (days)", "Max log size (MB)", "Stability-check window (seconds)"]) {
				expect(h.errorText(name)).toBe("");
			}
		});

		it("shows the rule counts, how many are off on this device, and no warning", async () => {
			const l = await loadFixture();
			const h = await openTab(l.tab);
			expect(pageValue(h.row("Import rules"))).toBe("2 rules, 1 off");
			expect(pageValue(h.row("Export rules"))).toBe("3 rules, 1 off");
			expect(h.row("Import rules").dataset["status"]).toBeUndefined();
			expect(h.row("Export rules").dataset["status"]).toBeUndefined();
		});

		it("shows every rule with its summary and per-device toggle (absent means off)", async () => {
			const l = await loadFixture();
			const h = await openTab(l.tab);

			h.openPage("Import rules");
			expect(isOn(h.row("Voice memos"))).toBe(true);
			expect(isOn(h.row("Snippets"))).toBe(false);
			expect(h.row("Voice memos").textContent).toContain("/Users/example/VoiceMemos → Inbox/Voice");
			expect(h.row("Voice memos").textContent).toContain("every 15m · move · suffix · flatten");
			expect(h.row("Snippets").textContent).toContain("dry-run");
			h.back();

			h.openPage("Export rules");
			expect(isOn(h.row("Projects backup"))).toBe(true);
			expect(isOn(h.row("Work tags"))).toBe(false); // synced from another device
			expect(isOn(h.row("Daily note"))).toBe(true);
			expect(h.row("Projects backup").textContent).toContain("Projects → /Users/example/Backup/Projects");
			expect(h.row("Work tags").textContent).toContain("[#work, #client] (all) → /Users/example/Backup/Work");
			expect(h.row("Daily note").textContent).toContain("Daily/Today.md → /Users/example/Backup/Daily");
		});

		it("keeps a changed option across a reload", async () => {
			const first = await loadFixture();
			const h = await openTab(first.tab);
			h.typeNumber("Audit retention (days)", 45);
			await h.flush();
			const saved = saveCalls(first).at(-1);
			expect(saved).toMatchObject({ globalSettings: { auditRetentionDays: 45, perFileTimeoutMs: 30000 } });
			expect((saved as { rules: unknown[] }).rules).toHaveLength(5);

			const second = await loadPlugin({ data: saved, deviceJson: first.files.get(DEVICE_PATH) });
			const h2 = await openTab(second.tab);
			expect(inputOf(h2.row("Audit retention (days)")).value).toBe("45");
		});
	});

	describe("search (F1)", () => {
		it("indexes every inventory option and the rules pages, with the PRD synonyms", async () => {
			const l = await loadFixture();
			const index = searchIndex(l.tab);
			const names = index.map((e) => e.name);
			expect(names).toEqual(
				expect.arrayContaining([
					"Per-file IO timeout (seconds)",
					"Audit retention (days)",
					"Max log size (MB)",
					"Stability-check window (seconds)",
					"Import rules",
					"Export rules",
					"Show audit log",
					"Purge audit log",
					"Debug logging",
				]),
			);
			const aliases = new Set(index.flatMap((e) => e.aliases));
			for (const synonym of ["verbose", "retention", "timeout", "log"]) expect(aliases).toContain(synonym);
			const byName = new Map(index.map((e) => [e.name, e.aliases]));
			expect(byName.get("Debug logging")).toContain("verbose");
			expect(byName.get("Stability-check window (seconds)")).toContain("timeout");
			expect(byName.get("Show audit log")).toContain("log");
			expect(byName.get("Purge audit log")).toContain("log");
		});

		it("does not index the header, rule rows or empty states", async () => {
			const l = await loadFixture();
			const names = searchIndex(l.tab).map((e) => e.name);
			expect(names).not.toContain("Hakobi");
			for (const rule of ["Voice memos", "Snippets", "Projects backup", "Work tags", "Daily note"]) {
				expect(names).not.toContain(rule);
			}
			expect(names.some((n) => n.includes("Add a rule"))).toBe(false);

			const empty = await loadPlugin({ data: EMPTY_DATA });
			const emptyNames = searchIndex(empty.tab).map((e) => e.name);
			expect(emptyNames.some((n) => n.includes("Add a rule"))).toBe(false);
			expect(emptyNames).toHaveLength(names.length);
		});
	});

	describe("add / edit / toggle / delete journey (F5, F6)", () => {
		it("manages an export tag rule through the modal editor", async () => {
			const changed = vi.spyOn(Scheduler.prototype, "onRuleChanged");
			const removed = vi.spyOn(Scheduler.prototype, "onRuleRemoved");
			const editorShow = vi.spyOn(RuleEditorModal.prototype, "show");
			const confirmShow = vi.spyOn(ConfirmModal.prototype, "show");
			const l = await loadPlugin({ data: EMPTY_DATA });
			const h = await openTab(l.tab);
			expect(pageValue(h.row("Export rules"))).toBe("No rules");

			// Add: + opens the real modal with the export editor.
			h.openPage("Export rules");
			expect(l.tab.containerEl.querySelector(".setting-list-empty")?.textContent).toContain("Export rules push files");
			h.clickAdd();
			const modal = lastInstance<RuleEditorModal>(editorShow);
			expect(modal.titleEl.textContent).toBe("New export rule");
			const save = buttonIn(modal.contentEl, "Save");
			expect(save.disabled).toBe(true);
			typeInto(inputOf(formRow(modal, "Name")), "Work notes");
			const sourceType = formRow(modal, "Source type").querySelector("select");
			if (!sourceType) throw new Error("no source type select");
			typeInto(sourceType, "tag", "change");
			typeInto(inputOf(formRow(modal, "Tags")), "#work, #todo");
			typeInto(inputOf(formRow(modal, "Destination path")), "/tmp/hakobi-e2e/out");
			expect(modal.contentEl.querySelector('[data-role="scope-error"]')?.textContent).toBe("");
			expect(save.disabled).toBe(false);
			save.click();
			await h.flush();

			expect(modal.close).toHaveBeenCalled();
			expect(hasRow(h, "Work notes")).toBe(true);
			expect(isOn(h.row("Work notes"))).toBe(true);
			expect(h.row("Work notes").textContent).toContain("[#work, #todo] (any) → /tmp/hakobi-e2e/out");
			expect(changed).toHaveBeenCalledTimes(1);
			const created = changed.mock.calls[0]?.[0];
			expect(created).toMatchObject({ name: "Work notes", direction: "export", sourceType: "tag" });
			const id = (created as { id: string }).id;
			expect(deviceState(l).ruleEnablement[id]).toBe(true);
			h.back();
			expect(pageValue(h.row("Export rules"))).toBe("1 rule");

			// Edit (rename): the row follows.
			h.openPage("Export rules");
			const edit = h.row("Work notes").querySelector<HTMLElement>('[aria-label="Edit"]');
			if (!edit) throw new Error("no edit button");
			edit.click();
			const editModal = lastInstance<RuleEditorModal>(editorShow);
			expect(editModal).not.toBe(modal);
			expect(editModal.titleEl.textContent).toBe("Edit export rule");
			expect(inputOf(formRow(editModal, "Tags")).value).toBe("#work, #todo");
			typeInto(inputOf(formRow(editModal, "Name")), "Work notes out");
			buttonIn(editModal.contentEl, "Save").click();
			await h.flush();
			expect(hasRow(h, "Work notes")).toBe(false);
			expect(hasRow(h, "Work notes out")).toBe(true);
			expect(changed).toHaveBeenCalledTimes(2);
			expect(changed.mock.calls[1]?.[0]).toMatchObject({ id, name: "Work notes out" });

			// Toggle off: persisted for this device only.
			const savesBefore = saveCalls(l).length;
			toggleOf(h.row("Work notes out")).click();
			await h.flush();
			expect(deviceState(l).ruleEnablement[id]).toBe(false);
			expect(saveCalls(l)).toHaveLength(savesBefore);
			expect(isOn(h.row("Work notes out"))).toBe(false);
			expect(changed).toHaveBeenCalledTimes(3);

			// Delete, cancel: the row stays, nothing removed.
			h.clickDelete("Work notes out");
			const cancelModal = lastInstance<ConfirmModal>(confirmShow);
			buttonIn(cancelModal.contentEl, "Cancel").click();
			await h.flush();
			expect(hasRow(h, "Work notes out")).toBe(true);
			expect(removed).not.toHaveBeenCalled();

			// Delete, confirm: gone from storage, device state and the schedule.
			h.clickDelete("Work notes out");
			const confirmModal = lastInstance<ConfirmModal>(confirmShow);
			expect(confirmModal).not.toBe(cancelModal);
			buttonIn(confirmModal.contentEl, "Delete").click();
			await h.flush();
			expect(hasRow(h, "Work notes out")).toBe(false);
			expect(removed).toHaveBeenCalledWith(id);
			expect(deviceState(l).ruleEnablement).not.toHaveProperty(id);
			const lastSave = saveCalls(l).at(-1);
			expect((lastSave as { rules: unknown[] }).rules).toEqual([]);
			h.back();
			expect(pageValue(h.row("Export rules"))).toBe("No rules");
		});

		it("cancelling the editor stores nothing and leaves the scheduler alone", async () => {
			const changed = vi.spyOn(Scheduler.prototype, "onRuleChanged");
			const editorShow = vi.spyOn(RuleEditorModal.prototype, "show");
			const l = await loadPlugin({ data: EMPTY_DATA });
			const h = await openTab(l.tab);
			h.openPage("Import rules");
			h.clickAdd();
			const modal = lastInstance<RuleEditorModal>(editorShow);
			expect(modal.titleEl.textContent).toBe("New import rule");
			buttonIn(modal.contentEl, "Cancel").click();
			await h.flush();
			expect(changed).not.toHaveBeenCalled();
			expect(l.plugin.saveData).not.toHaveBeenCalled();
			expect(l.tab.containerEl.querySelector(".setting-list-empty")).not.toBeNull();
		});
	});

	describe("navigation stability (F2)", () => {
		it("keeps exactly one header and no duplicated controls over 3 page round trips", async () => {
			const l = await loadFixture();
			const h = await openTab(l.tab);
			const names = (): string[] =>
				Array.from(l.tab.containerEl.querySelectorAll<HTMLElement>("[data-setting-name]")).map((el) => el.dataset["settingName"] ?? "");
			const initial = names();
			for (let i = 0; i < 3; i++) {
				h.openPage(i % 2 === 0 ? "Import rules" : "Export rules");
				l.tab.update();
				h.back();
				l.tab.update();
				await h.flush();
			}
			expect(l.tab.containerEl.querySelectorAll(".hakobi-settings-header")).toHaveLength(1);
			expect(l.tab.containerEl.querySelectorAll(".hakobi-header-text")).toHaveLength(1);
			expect(names()).toEqual(initial);
			expect(new Set(names()).size).toBe(names().length);
			expect(l.tab.containerEl.querySelectorAll('[role="switch"]')).toHaveLength(1); // Debug logging only
		});
	});

	describe("status bar (F7)", () => {
		it("opens the Hakobi tab root without calling display()", async () => {
			const l = await loadFixture();
			const display = vi.spyOn(l.tab, "display");
			// Like the real modal, openTabById re-opens (re-renders) the tab at its root page.
			l.setting.openTabById.mockImplementation(() => openSettingTab(l.tab));
			const h = await openTab(l.tab);
			h.openPage("Export rules");

			const statusEl = (l.plugin.addStatusBarItem as unknown as { mock: { results: Array<{ value: HTMLElement }> } }).mock.results[0]?.value;
			if (!statusEl) throw new Error("no status bar item");
			statusEl.click();

			expect(l.setting.open).toHaveBeenCalledTimes(1);
			expect(l.setting.openTabById).toHaveBeenCalledWith("miyo-hakobi");
			expect(display).not.toHaveBeenCalled();
			expect(l.tab.containerEl.querySelector(".setting-page-title")).toBeNull();
			expect(l.tab.containerEl.querySelectorAll(".hakobi-settings-header")).toHaveLength(1);
			expect(hasRow(h, "Import rules")).toBe(true);
		});
	});

	describe("live debug logging (F4)", () => {
		it("gates log.debug by the tab's toggle without a reload", async () => {
			const l = await loadPlugin({ data: EMPTY_DATA });
			const h = await openTab(l.tab);
			const emitted = (): boolean => debugSpy.mock.calls.some((c) => c.includes("e2e-probe"));

			log.debug("e2e-probe");
			expect(emitted()).toBe(false);

			toggleOf(h.row("Debug logging")).click();
			await h.flush();
			log.debug("e2e-probe");
			expect(emitted()).toBe(true);
			expect(l.plugin.saveData).toHaveBeenLastCalledWith(expect.objectContaining({ globalSettings: expect.objectContaining({ debugLogging: true }) }));

			debugSpy.mockClear();
			toggleOf(h.row("Debug logging")).click();
			await h.flush();
			log.debug("e2e-probe");
			expect(emitted()).toBe(false);
		});
	});
});
