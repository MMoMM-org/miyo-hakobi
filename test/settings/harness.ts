/**
 * Why: one place that drives a declarative settings tab the way a user does
 * (open it, navigate pages, type, add/delete list entries) on top of the
 * renderer mock, so settings tests read as behaviour, not DOM plumbing.
 */

import { onTestFinished } from "vitest";
import { openSettingTab, openSettingPage, settingsBack, type PluginSettingTab } from "../__mocks__/obsidian";

export interface Harness {
	tab: PluginSettingTab;
	/** The row of a setting (or page entry) by name; throws when absent. */
	row(name: string): HTMLElement;
	/** Navigates into a page by name (as clicking its entry does). */
	openPage(name: string): void;
	/** Goes back one page level. */
	back(): void;
	/** Types a value into the row's number/text input (fires `input`). */
	typeNumber(name: string, value: number | string): void;
	/** Validation message shown in the row's error element ("" when none). */
	errorText(name: string): string;
	/** Clicks the add button of the list with this heading (first list when omitted). */
	clickAdd(heading?: string): void;
	/** Clicks the delete button of the list row with this name. */
	clickDelete(name: string): void;
	/** Lets async saves, validations and re-renders settle. */
	flush(): Promise<void>;
}

export async function openTab(tab: PluginSettingTab): Promise<Harness> {
	onTestFinished(() => tab.hide());
	openSettingTab(tab);
	const row = (name: string): HTMLElement => {
		const el = tab.containerEl.querySelector<HTMLElement>(`[data-setting-name="${name}"]`);
		if (!el) throw new Error(`no setting ${name}`);
		return el;
	};
	const harness: Harness = {
		tab,
		row,
		openPage: (name) => openSettingPage(tab, name),
		back: () => settingsBack(tab),
		typeNumber: (name, value) => {
			const input = row(name).querySelector("input");
			if (!input) throw new Error(`no input in ${name}`);
			input.value = String(value);
			input.dispatchEvent(new Event("input"));
		},
		errorText: (name) => row(name).querySelector(".setting-item-error")?.textContent ?? "",
		clickAdd: (heading) => {
			const groups = Array.from(tab.containerEl.querySelectorAll<HTMLElement>(".setting-group"));
			const group = heading === undefined ? groups.find((g) => g.querySelector(".setting-list-add")) : groups.find((g) => g.querySelector(".setting-group-heading")?.textContent === heading);
			const add = group?.querySelector<HTMLElement>(".setting-list-add");
			if (!add) throw new Error(`no add button${heading === undefined ? "" : ` in ${heading}`}`);
			add.click();
		},
		clickDelete: (name) => {
			const del = row(name).querySelector<HTMLElement>(".setting-list-delete");
			if (!del) throw new Error(`no delete button on ${name}`);
			del.click();
		},
		flush: async () => {
			for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
		},
	};
	await harness.flush();
	return harness;
}
