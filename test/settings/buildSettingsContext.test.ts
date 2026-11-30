/**
 * Tests for buildSettingsContext (spec 003, T3.2 hardening): the global-settings
 * save wrapper sets the live settings first, persists, and triggers the
 * best-effort rotation check; the remaining seams are passed through.
 */

import { describe, it, expect, vi } from "vitest";
import { App } from "../__mocks__/obsidian";
import { buildSettingsContext, type SettingsContextDeps } from "../../src/settings/buildSettingsContext";
import { DEFAULT_GLOBAL_SETTINGS } from "../../src/persistence/RuleStore";
import type { SettingsModel } from "../../src/settings/SettingsModel";
import type { GlobalSettings } from "../../src/types/index";

function setup(overrides: Partial<SettingsContextDeps> = {}) {
	let live: GlobalSettings = { ...DEFAULT_GLOBAL_SETTINGS };
	const order: string[] = [];
	const deps: SettingsContextDeps = {
		app: new App() as never,
		model: { actions: { afterEditorSave: vi.fn(async () => {}) } } as unknown as SettingsModel,
		notices: { transient: vi.fn() },
		editors: { importEditor: {} as never, exportEditor: {} as never },
		setLiveSettings: vi.fn((s: GlobalSettings) => {
			order.push("set");
			live = s;
		}),
		persistSettings: vi.fn(async () => {
			order.push("persist");
		}),
		rotate: vi.fn(async () => {
			order.push("rotate");
		}),
		audit: {
			filePresent: vi.fn(async () => true),
			currentMonthPath: () => "/a/2026-11.ndjson",
			openInDefaultApp: vi.fn(async () => {}),
			purgeAll: vi.fn(async () => {}),
		},
		...overrides,
	};
	return { ctx: buildSettingsContext(deps), deps, order, live: () => live };
}

const NEXT: GlobalSettings = { ...DEFAULT_GLOBAL_SETTINGS, auditRetentionDays: 5, auditMaxBytes: 2048 };

describe("buildSettingsContext saveGlobalSettings", () => {
	it("sets the live settings before persisting, then triggers rotation with the new limits", async () => {
		const { ctx, deps, order, live } = setup();
		await ctx.saveGlobalSettings(NEXT);
		expect(live()).toBe(NEXT);
		expect(deps.persistSettings).toHaveBeenCalledWith(NEXT);
		expect(deps.rotate).toHaveBeenCalledWith({ maxBytes: 2048, retentionDays: 5 });
		expect(order).toEqual(["set", "persist", "rotate"]);
	});

	it("assigns the live settings synchronously, before the persist resolves", () => {
		const { ctx, live } = setup({ persistSettings: () => new Promise<void>(() => {}) });
		void ctx.saveGlobalSettings(NEXT);
		expect(live()).toBe(NEXT);
	});

	it("swallows a failing rotation check (best-effort)", async () => {
		const { ctx } = setup({ rotate: vi.fn(async () => Promise.reject(new Error("no audit dir"))) });
		await expect(ctx.saveGlobalSettings(NEXT)).resolves.toBeUndefined();
	});

	it("propagates a persist failure so the caller can report it, and skips rotation", async () => {
		const { ctx, deps } = setup({ persistSettings: vi.fn(async () => Promise.reject(new Error("disk full"))) });
		await expect(ctx.saveGlobalSettings(NEXT)).rejects.toThrow("disk full");
		expect(deps.rotate).not.toHaveBeenCalled();
	});
});

describe("buildSettingsContext seams", () => {
	it("passes app, model, notices and audit helpers through", () => {
		const { ctx, deps } = setup();
		expect(ctx.app).toBe(deps.app);
		expect(ctx.model).toBe(deps.model);
		expect(ctx.notices).toBe(deps.notices);
		expect(ctx.audit).toBe(deps.audit);
	});

	it("confirmDelete runs the traced delete through the context's confirm", async () => {
		const { ctx } = setup();
		const confirm = vi.spyOn(ctx, "confirm").mockResolvedValue(false);
		const refresh = vi.fn(async () => {});
		(ctx.model as unknown as { refresh: () => Promise<void> }).refresh = refresh;
		await ctx.confirmDelete({ id: "r1", name: "R", direction: "import" } as never);
		expect(confirm).toHaveBeenCalledTimes(1);
		expect(refresh).toHaveBeenCalledTimes(1);
	});
});
