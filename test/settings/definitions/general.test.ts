/**
 * Tests for the four top-level number rows (spec 003, T2.3): copy, search
 * aliases, min/step, and the inline-validation contract through the harness.
 */

import { describe, it, expect, vi } from "vitest";
import { App, Plugin, PluginSettingTab, type DefinitionItem } from "../../__mocks__/obsidian";
import { generalItems } from "../../../src/settings/definitions/general";
import { CONTROL_KEYS } from "../../../src/settings/controlValues";
import type { SettingsContext } from "../../../src/settings/definitions/context";
import { openTab } from "../harness";

const ctx = {} as SettingsContext;

const ROWS = [
	{ name: "Per-file IO timeout (seconds)", desc: "Maximum time allowed for a single file operation before it is abandoned. Default: 10.", key: "perFileTimeoutSec", aliases: ["timeout", "io"], display: 10 },
	{ name: "Audit retention (days)", desc: "How many days of audit log entries to keep. Older month-files are pruned on the next run. Default: 90.", key: "auditRetentionDays", aliases: ["retention", "log", "prune"], display: 90 },
	{ name: "Max log size (MB)", desc: "Rotate the audit log when the active NDJSON file exceeds this size. Default: 10.", key: "auditMaxMb", aliases: ["rotate", "rotation", "log size"], display: 10 },
	{ name: "Stability-check window (seconds)", desc: "How long a file's mtime must be stable before it is considered safe to copy. Default: 2.", key: "stabilityCheckSec", aliases: ["stable", "mtime", "wait", "timeout"], display: 2 },
] as const;

class GeneralTab extends PluginSettingTab {
	readonly saved: Array<[string, unknown]> = [];
	override getSettingDefinitions(): DefinitionItem[] {
		return generalItems(ctx) as DefinitionItem[];
	}
	override getControlValue(key: string): number {
		return ROWS.find((r) => r.key === key)?.display ?? 0;
	}
	override setControlValue(key: string, value: unknown): void {
		this.saved.push([key, value]);
	}
}

function makeTab(): GeneralTab {
	const app = new App();
	return new GeneralTab(app, new Plugin(app));
}

describe("generalItems", () => {
	const items = generalItems(ctx) as DefinitionItem[];

	it("returns exactly the 4 number rows, top-level, without a group heading", () => {
		expect(items).toHaveLength(4);
		for (const item of items) {
			expect(item.type).toBeUndefined();
			expect(item.heading).toBeUndefined();
		}
	});

	it.each(ROWS)("$name has today's copy, aliases, min 1 and the CONTROL_KEYS validator", (row) => {
		const def = items.find((i) => i.name === row.name);
		expect(def).toBeDefined();
		expect(def?.desc).toBe(row.desc);
		expect(def?.aliases).toEqual(row.aliases);
		expect(def?.control).toMatchObject({ type: "number", key: row.key, min: 1, step: 1 });
		expect(def?.control?.validate).toBe(CONTROL_KEYS[row.key].validate);
	});

	it("shows the display value and calls setControlValue with the display value on a valid edit", async () => {
		const tab = makeTab();
		const h = await openTab(tab);
		expect((h.row(ROWS[0].name).querySelector("input") as HTMLInputElement).value).toBe("10");
		h.typeNumber(ROWS[0].name, 30);
		await h.flush();
		expect(tab.saved).toEqual([["perFileTimeoutSec", 30]]);
		expect(h.errorText(ROWS[0].name)).toBe("");
	});

	it.each([0, -1, 1.5])("rejects %s inline and does not save", async (bad) => {
		const tab = makeTab();
		const spy = vi.spyOn(tab, "setControlValue");
		const h = await openTab(tab);
		for (const row of ROWS) {
			h.typeNumber(row.name, bad);
			await h.flush();
			expect(h.errorText(row.name)).toBe("Enter a whole number greater than 0.");
		}
		expect(spy).not.toHaveBeenCalled();
	});
});
