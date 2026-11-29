/**
 * Tests for the brand header row: it must be a single, unsearchable row that
 * survives re-renders and page round trips without duplicating (spec 003, T2.2).
 */

import { describe, it, expect } from "vitest";
import { App, Plugin, PluginSettingTab, Setting, type DefinitionItem } from "../../__mocks__/obsidian";
import { HeaderSection } from "../../../src/settings/HeaderSection";
import { headerItem } from "../../../src/settings/definitions/header";
import { openTab } from "../harness";

const MANIFEST = {
	id: "miyo-hakobi",
	name: "MiYo Hakobi",
	version: "0.0.0",
	minAppVersion: "1.5.7",
	description: "d",
	author: "Marcus Breiden <marcus@mmomm.org>",
	authorUrl: "https://www.mmomm.org",
	isDesktopOnly: true as const,
};

class HeaderTab extends PluginSettingTab {
	items: DefinitionItem[];
	constructor(app: App, plugin: Plugin, items: DefinitionItem[]) {
		super(app, plugin);
		this.items = items;
	}
	override getSettingDefinitions(): DefinitionItem[] {
		return this.items;
	}
}

function makeItem() {
	return headerItem(new HeaderSection({ plugin: { manifest: MANIFEST } }));
}

function makeTab(extra: DefinitionItem[] = []): HeaderTab {
	const app = new App();
	return new HeaderTab(app, new Plugin(app), [makeItem() as DefinitionItem, ...extra]);
}

describe("headerItem", () => {
	it("is named Hakobi, kept out of search, and has a render function", () => {
		const item = makeItem();
		expect(item.name).toBe("Hakobi");
		expect(item.searchable).toBe(false);
		expect(typeof item.render).toBe("function");
	});

	it("renders name, version, author, Documentation link, tagline and hanko", async () => {
		const h = await openTab(makeTab());
		const el = h.row("Hakobi");
		expect(el.querySelector(".hakobi-plugin-name")?.textContent).toBe("MiYo Hakobi");
		expect(el.textContent).toContain("v0.0.0");
		expect(el.textContent).toContain("Marcus Breiden");
		expect(el.textContent).toContain("Documentation");
		expect(el.querySelector(".hakobi-tagline")?.textContent).toBe("Scheduled Vault Import/Export");
		expect(el.querySelector("img.hakobi-header-hanko")).not.toBeNull();
	});

	it("never duplicates the header across re-renders and a page round trip", async () => {
		const tab = makeTab([{ type: "page", name: "Sub", items: [] } as DefinitionItem]);
		const h = await openTab(tab);
		for (let i = 0; i < 3; i++) {
			tab.update();
			await h.flush();
		}
		h.openPage("Sub");
		await h.flush();
		h.back();
		await h.flush();
		expect(tab.containerEl.querySelectorAll(".hakobi-settings-header")).toHaveLength(1);
	});

	it("render returns undefined (CON-5)", () => {
		const app = new App();
		const tab = new HeaderTab(app, new Plugin(app), []);
		expect(makeItem().render?.(new Setting(tab.containerEl))).toBeUndefined();
	});
});
