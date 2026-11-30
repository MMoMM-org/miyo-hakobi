/**
 * Tests for the audit log group: show and purge flows, notices, the destructive
 * purge button and CON-5 render bodies (spec 003, T2.4).
 */

import { describe, it, expect, vi } from "vitest";
import { App, Plugin, PluginSettingTab, Setting, type DefinitionItem } from "../../__mocks__/obsidian";
import { auditLogGroup } from "../../../src/settings/definitions/auditLog";
import type { SettingsContext } from "../../../src/settings/definitions/context";
import { openTab } from "../harness";

const PATH = "/vault/.obsidian/plugins/miyo-hakobi/audit-2026-11.ndjson";

function makeCtx(over: { present?: boolean; open?: () => Promise<void>; confirm?: boolean; purge?: () => Promise<void> } = {}) {
	const audit = {
		filePresent: vi.fn(() => Promise.resolve(over.present ?? true)),
		currentMonthPath: vi.fn(() => PATH),
		openInDefaultApp: vi.fn(over.open ?? (() => Promise.resolve())),
		purgeAll: vi.fn(over.purge ?? (() => Promise.resolve())),
	};
	const notices = { transient: vi.fn() };
	const confirm = vi.fn((_message: string, _label?: string) => Promise.resolve(over.confirm ?? true));
	const ctx = { audit, notices, confirm } as unknown as SettingsContext;
	return { ctx, audit, notices, confirm };
}

class AuditTab extends PluginSettingTab {
	private readonly ctx: SettingsContext;
	constructor(app: App, plugin: Plugin, ctx: SettingsContext) {
		super(app, plugin);
		this.ctx = ctx;
	}
	override getSettingDefinitions(): DefinitionItem[] {
		return [auditLogGroup(this.ctx) as DefinitionItem];
	}
}

async function open(ctx: SettingsContext) {
	const app = new App();
	return openTab(new AuditTab(app, new Plugin(app), ctx));
}

function button(row: HTMLElement): HTMLButtonElement {
	const b = row.querySelector("button");
	if (!b) throw new Error("no button");
	return b;
}

describe("auditLogGroup", () => {
	it("is headed Audit log with both rows and their aliases", () => {
		const group = auditLogGroup(makeCtx().ctx);
		expect(group.heading).toBe("Audit log");
		const items = group.items as { name: string; aliases?: string[] }[];
		expect(items.map((i) => i.name)).toEqual(["Show audit log", "Purge audit log"]);
		expect(items[0]?.aliases).toEqual(["log", "ndjson", "open log"]);
		expect(items[1]?.aliases).toEqual(["log", "delete log", "clear"]);
	});

	it("renders the Show button and the destructive Purge button", async () => {
		const h = await open(makeCtx().ctx);
		expect(button(h.row("Show audit log")).textContent).toBe("Show audit log");
		expect(h.row("Show audit log").textContent).toContain("Open the current-month audit log file");
		const purge = button(h.row("Purge audit log"));
		expect(purge.textContent).toBe("Purge audit log now");
		expect(purge.classList.contains("mod-warning")).toBe(true);
		expect(h.row("Purge audit log").textContent).toContain("This cannot be undone.");
	});

	it("opens the current-month file when present", async () => {
		const { ctx, audit } = makeCtx();
		const h = await open(ctx);
		button(h.row("Show audit log")).click();
		await h.flush();
		expect(audit.openInDefaultApp).toHaveBeenCalledWith(PATH);
	});

	it("notices when no audit log exists yet", async () => {
		const { ctx, audit, notices } = makeCtx({ present: false });
		const h = await open(ctx);
		button(h.row("Show audit log")).click();
		await h.flush();
		expect(audit.openInDefaultApp).not.toHaveBeenCalled();
		expect(notices.transient).toHaveBeenCalledWith("No audit log entries yet");
	});

	it("reports the reason and path when opening fails", async () => {
		const { ctx, notices } = makeCtx({ open: () => Promise.reject(new Error("no app")) });
		const h = await open(ctx);
		button(h.row("Show audit log")).click();
		await h.flush();
		expect(notices.transient).toHaveBeenCalledWith(`Couldn't open audit log: no app — file is at: ${PATH}`);
	});

	it("purges after confirmation and notices", async () => {
		const { ctx, audit, notices, confirm } = makeCtx({ confirm: true });
		const h = await open(ctx);
		button(h.row("Purge audit log")).click();
		await h.flush();
		expect(confirm).toHaveBeenCalledWith("Purge all audit log entries? This cannot be undone.");
		expect(audit.purgeAll).toHaveBeenCalledOnce();
		expect(notices.transient).toHaveBeenCalledWith("Audit log purged");
	});

	it("reports the reason and skips the success notice when purging fails", async () => {
		const { ctx, notices } = makeCtx({ purge: () => Promise.reject(new Error("disk locked")) });
		const h = await open(ctx);
		button(h.row("Purge audit log")).click();
		await h.flush();
		expect(notices.transient).toHaveBeenCalledWith("Couldn't purge audit log: disk locked");
		expect(notices.transient).not.toHaveBeenCalledWith("Audit log purged");
	});

	it("formats a non-Error purge rejection with String()", async () => {
		const { ctx, notices } = makeCtx({ purge: () => Promise.reject("boom") });
		const h = await open(ctx);
		button(h.row("Purge audit log")).click();
		await h.flush();
		expect(notices.transient).toHaveBeenCalledWith("Couldn't purge audit log: boom");
	});

	it("does not purge when declined", async () => {
		const { ctx, audit, notices } = makeCtx({ confirm: false });
		const h = await open(ctx);
		button(h.row("Purge audit log")).click();
		await h.flush();
		expect(audit.purgeAll).not.toHaveBeenCalled();
		expect(notices.transient).not.toHaveBeenCalled();
	});

	it("does not accumulate buttons on re-render", async () => {
		const h = await open(makeCtx().ctx);
		h.tab.update();
		await h.flush();
		expect(h.row("Show audit log").querySelectorAll("button")).toHaveLength(1);
	});

	it("render callbacks return undefined (CON-5)", () => {
		const app = new App();
		const tab = new AuditTab(app, new Plugin(app), makeCtx().ctx);
		const items = auditLogGroup(makeCtx().ctx).items as DefinitionItem[];
		for (const item of items) {
			expect(item.render?.(new Setting(tab.containerEl))).toBeUndefined();
		}
	});
});
