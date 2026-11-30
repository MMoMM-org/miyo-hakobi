/**
 * Tests for the Developer group (spec 003, T2.3): heading, the single
 * debugLogging toggle, and the copy preserved verbatim from spec 002.
 */

import { describe, it, expect } from "vitest";
import { App, Plugin, PluginSettingTab, type DefinitionItem } from "../../__mocks__/obsidian";
import { developerGroup, DEBUG_LOGGING_DESC } from "../../../src/settings/definitions/developer";
import type { SettingsContext } from "../../../src/settings/definitions/context";
import { openTab } from "../harness";

const ctx = {} as SettingsContext;

const SPEC_002_DESC =
	"Write per-run details to the developer console (off by default). Requires the developer tools Verbose log level. Load events and a daily summary are always written at that level; errors always show.";

class DevTab extends PluginSettingTab {
	readonly saved: Array<[string, unknown]> = [];
	override getSettingDefinitions(): DefinitionItem[] {
		return [developerGroup(ctx) as DefinitionItem];
	}
	override getControlValue(): boolean {
		return false;
	}
	override setControlValue(key: string, value: unknown): void {
		this.saved.push([key, value]);
	}
}

describe("developerGroup", () => {
	it("keeps the spec 002 description byte-identical", () => {
		expect(DEBUG_LOGGING_DESC).toBe(SPEC_002_DESC);
	});

	it("is a group headed Developer with one Debug logging toggle", () => {
		const group = developerGroup(ctx) as DefinitionItem;
		expect(group.type).toBe("group");
		expect(group.heading).toBe("Developer");
		const items = group.items ?? [];
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({
			name: "Debug logging",
			desc: SPEC_002_DESC,
			aliases: ["verbose", "debug", "console"],
			control: { type: "toggle", key: "debugLogging" },
		});
	});

	it("renders under the Developer heading and saves the toggled value", async () => {
		const app = new App();
		const tab = new DevTab(app, new Plugin(app));
		const h = await openTab(tab);
		expect(tab.containerEl.querySelector(".setting-group-heading")?.textContent).toBe("Developer");
		h.row("Debug logging").querySelector<HTMLElement>("[role=switch]")?.click();
		await h.flush();
		expect(tab.saved).toEqual([["debugLogging", true]]);
	});
});
