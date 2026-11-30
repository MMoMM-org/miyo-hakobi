/**
 * Why: a stand-in for the Obsidian 1.13 settings modal. It renders what a
 * tab's `getSettingDefinitions()` returns (groups, lists, pages, control /
 * action / render rows) the way the host does, so tests exercise real render
 * paths (render cleanups, the CON-5 return-value crash, duplicate rows on
 * re-render) that shape-only definition tests cannot see.
 *
 * Re-exported from obsidian.ts. It only touches obsidian.ts bindings at call
 * time, which keeps the import cycle safe.
 *
 * Host behaviours modelled: `update()` re-renders only an open tab; render
 * callbacks run once per render; cleanups run before each re-render, on page
 * navigation and on hide(); a render row's Setting survives re-renders and only
 * its control element is cleared (Setting.clear()); `visible` / `disabled`
 * are re-applied by refreshDomState().
 */

import { Setting, SettingGroup, ExtraButtonComponent, makeObsidianEl } from "./obsidian";
import type { PluginSettingTab } from "./obsidian";

type Predicate = boolean | (() => boolean);
type ValidateResult = string | void | Promise<string | void>;

export interface ControlDefinition {
	type: string;
	key: string;
	defaultValue?: unknown;
	options?: Record<string, string>;
	placeholder?: string;
	validate?: (value: never) => ValidateResult;
	disabled?: Predicate;
}

/** One flat shape for every definition kind; the renderer narrows by `type` / members. */
export interface DefinitionItem {
	type?: "group" | "list" | "page";
	name?: string;
	desc?: string | DocumentFragment;
	heading?: string;
	cls?: string;
	aliases?: string[];
	searchable?: Predicate;
	visible?: Predicate;
	disabled?: Predicate;
	displayValue?: string | (() => string);
	status?: "warning" | null | (() => "warning" | null);
	emptyState?: string | DocumentFragment;
	addItem?: { name: string; action: (el: HTMLElement) => void };
	onDelete?: (index: number) => void;
	onReorder?: (from: number, to: number) => void;
	extraButtons?: Array<(component: ExtraButtonComponent) => unknown>;
	items?: DefinitionItem[];
	control?: ControlDefinition;
	action?: (el: HTMLElement, index: number) => void;
	render?: (setting: Setting, group: SettingGroup) => unknown;
}

interface Rendered {
	el: HTMLElement;
	visible?: Predicate;
	disabled?: Predicate;
	setting?: Setting;
}

function evaluate(predicate: Predicate | undefined, fallback: boolean): boolean {
	if (predicate === undefined) return fallback;
	return typeof predicate === "function" ? predicate() : predicate;
}

/** Finds a page by name among `items`, descending into groups and lists but not into other pages. */
function findPage(items: readonly DefinitionItem[], name: string): DefinitionItem | undefined {
	for (const item of items) {
		if (item.type === "page" && item.name === name) return item;
		if (item.type === "group" || item.type === "list") {
			const inner = findPage(item.items ?? [], name);
			if (inner) return inner;
		}
	}
	return undefined;
}

export class SettingsHost {
	private open = false;
	private stack: string[] = [];
	private rendered: Rendered[] = [];
	private cleanups: Array<() => void> = [];
	private renderRows = new Map<string, Setting>();

	constructor(private readonly tab: PluginSettingTab) {}

	/** Called by tab.update(): re-render only if the tab is shown. */
	rerender(): void {
		if (!this.open) return;
		while (this.stack.length > 0 && !this.pageItems(this.stack)) this.stack.pop();
		this.show();
	}

	show(): void {
		this.open = true;
		this.renderCurrentPage();
	}

	close(): void {
		this.runCleanups();
		this.rendered = [];
		this.renderRows.clear();
		this.stack = [];
		this.open = false;
		this.tab.containerEl.empty();
	}

	openPage(name: string): void {
		const items = this.currentItems();
		if (!findPage(items, name)) throw new Error(`no page ${name}`);
		this.stack.push(name);
		this.renderRows.clear();
		this.show();
	}

	back(): void {
		if (this.stack.length === 0) return;
		this.stack.pop();
		this.renderRows.clear();
		this.show();
	}

	refresh(): void {
		for (const r of this.rendered) {
			r.el.hidden = !evaluate(r.visible, true);
			if (r.setting && r.disabled !== undefined) r.setting.setDisabled(evaluate(r.disabled, false));
		}
	}

	private currentItems(): DefinitionItem[] {
		return this.pageItems(this.stack) ?? [];
	}

	private pageItems(stack: readonly string[]): DefinitionItem[] | undefined {
		let items: DefinitionItem[] = this.tab.settingItems;
		for (const name of stack) {
			const page = findPage(items, name);
			if (!page) return undefined;
			items = page.items ?? [];
		}
		return items;
	}

	private runCleanups(): void {
		const cleanups = this.cleanups;
		this.cleanups = [];
		for (const cleanup of cleanups) cleanup();
	}

	private renderCurrentPage(): void {
		this.runCleanups();
		this.rendered = [];
		const root = this.tab.containerEl;
		root.empty();
		const title = this.stack.at(-1);
		if (title !== undefined) root.createDiv({ cls: "setting-page-title", text: title });
		this.currentItems().forEach((item, i) => this.renderItem(item, root, null, String(i), i));
		this.refresh();
	}

	private renderItem(item: DefinitionItem, parent: HTMLElement, group: SettingGroup | null, path: string, index: number): Setting | null {
		if (item.type === "group" || item.type === "list") {
			this.renderGroup(item, parent, path);
			return null;
		}
		const key = `${this.stack.join(">")}|${path}`;
		const reused = item.render ? this.renderRows.get(key) : undefined;
		const setting = reused ?? new Setting(parent);
		if (reused) {
			reused.clear();
			parent.appendChild(reused.settingEl);
		}
		if (item.name !== undefined) setting.setName(item.name);
		if (item.desc !== undefined) setting.setDesc(item.desc);
		const rendered: Rendered = { el: setting.settingEl, visible: item.visible, setting };
		this.rendered.push(rendered);

		if (item.type === "page") {
			this.renderPageEntry(item, setting);
		} else if (item.render) {
			this.renderRows.set(key, setting);
			const cleanup: unknown = item.render(setting, group ?? new SettingGroup(makeObsidianEl("div")));
			if (typeof cleanup === "function") this.cleanups.push(cleanup as () => void);
			else if (cleanup !== undefined) throw new Error(`render of "${item.name ?? path}" must return a cleanup function or undefined`);
		} else if (item.action) {
			const action = item.action;
			rendered.disabled = item.disabled;
			setting.settingEl.addEventListener("click", () => {
				if (!evaluate(item.disabled, false)) action(setting.settingEl, index);
			});
		} else if (item.control) {
			rendered.disabled = item.control.disabled;
			this.renderControl(setting, item.control);
		}
		return setting;
	}

	private renderGroup(item: DefinitionItem, parent: HTMLElement, path: string): void {
		const g = new SettingGroup(parent);
		if (item.heading) g.setHeading(item.heading);
		if (item.cls) g.addClass(item.cls);
		this.rendered.push({ el: g.groupEl, visible: item.visible });
		for (const build of item.extraButtons ?? []) g.addExtraButton(build);
		const children = item.items ?? [];
		children.forEach((child, i) => {
			const setting = this.renderItem(child, g.listEl, g, `${path}.${i}`, i);
			if (setting && item.type === "list" && item.onDelete) this.addDelete(setting, item.onDelete, i);
		});
		if (item.type !== "list") return;
		if (children.length === 0 && item.emptyState !== undefined) {
			const empty = g.listEl.createDiv({ cls: "setting-list-empty" });
			if (typeof item.emptyState === "string") empty.textContent = item.emptyState;
			else empty.appendChild(item.emptyState.cloneNode(true));
		}
		if (item.addItem) {
			const { name, action } = item.addItem;
			const add = g.headingEl.createEl("button", { cls: "setting-list-add", attr: { "aria-label": name } });
			add.addEventListener("click", () => action(add));
		}
	}

	private addDelete(setting: Setting, onDelete: (index: number) => void, index: number): void {
		const button = setting.settingEl.createEl("button", { cls: "setting-list-delete", attr: { "aria-label": "Delete" } });
		button.addEventListener("click", () => onDelete(index));
	}

	private renderPageEntry(item: DefinitionItem, setting: Setting): void {
		const display = typeof item.displayValue === "function" ? item.displayValue() : item.displayValue;
		const status = typeof item.status === "function" ? item.status() : item.status;
		setting.settingEl.dataset["page"] = "true";
		if (status) setting.settingEl.dataset["status"] = status;
		if (display) setting.controlEl.createSpan({ cls: "setting-page-value", text: display });
		const name = item.name;
		if (name !== undefined && item.items) setting.settingEl.addEventListener("click", () => this.openPage(name));
	}

	private renderControl(setting: Setting, control: ControlDefinition): void {
		const stored = this.tab.getControlValue(control.key) ?? control.defaultValue;
		const commit = (value: unknown): void => this.commit(setting, control, value);
		switch (control.type) {
			case "toggle":
				setting.addToggle((t) => t.setValue(Boolean(stored)).onChange(commit));
				break;
			case "dropdown":
				setting.addDropdown((d) => {
					for (const [value, label] of Object.entries(control.options ?? {})) d.addOption(value, label);
					d.setValue(String(stored ?? "")).onChange(commit);
				});
				break;
			case "number":
			case "slider":
				setting.addText((t) => {
					t.inputEl.type = "number";
					t.setValue(stored === undefined ? "" : String(stored)).onChange((v) => commit(v.trim() === "" ? Number.NaN : Number(v)));
				});
				if (stored !== undefined) this.validateOnMount(setting, control, Number(stored));
				return;
			default:
				setting.addText((t) => t.setValue(String(stored ?? "")).setPlaceholder(control.placeholder ?? "").onChange(commit));
				if (stored !== undefined) this.validateOnMount(setting, control, String(stored));
				return;
		}
		if (stored !== undefined) this.validateOnMount(setting, control, stored);
	}

	/** The host validates the seeded value once on mount and shows the message; it never rewrites it. */
	private validateOnMount(setting: Setting, control: ControlDefinition, value: unknown): void {
		this.settle(control.validate?.(value as never), (error) => setting.setErrorMessage(error));
	}

	private commit(setting: Setting, control: ControlDefinition, value: unknown): void {
		this.settle(control.validate?.(value as never), (error) => {
			setting.setErrorMessage(error);
			if (error === "") void this.tab.setControlValue(control.key, value);
		});
	}

	private settle(result: ValidateResult | undefined, apply: (error: string) => void): void {
		const normalise = (r: string | void): string => (typeof r === "string" ? r : "");
		if (result instanceof Promise) void result.then((r) => apply(normalise(r)));
		else apply(normalise(result));
	}
}

/** Open a tab the way the settings modal does: update, then render declaratively (or fall back to display()). */
export function openSettingTab(tab: PluginSettingTab): void {
	tab.hide();
	tab.update();
	if (tab.settingItems.length > 0) tab._host.show();
	else tab.display();
}

/** Navigate to a page (declared on the current page or one of its groups) by name. */
export function openSettingPage(tab: PluginSettingTab, name: string): void {
	tab._host.openPage(name);
}

/** Go back one page level. */
export function settingsBack(tab: PluginSettingTab): void {
	tab._host.back();
}

/** What the modal search would index: name and aliases of visible, searchable rows. */
export function searchIndex(tab: PluginSettingTab): Array<{ name: string; aliases: string[] }> {
	tab.update();
	const out: Array<{ name: string; aliases: string[] }> = [];
	const walk = (items: readonly DefinitionItem[]): void => {
		for (const item of items) {
			if (!evaluate(item.visible, true)) continue;
			const container = item.type === "group" || item.type === "list";
			if (!container && item.name !== undefined && evaluate(item.searchable, true)) out.push({ name: item.name, aliases: item.aliases ?? [] });
			walk(item.items ?? []);
		}
	};
	walk(tab.settingItems);
	return out;
}
