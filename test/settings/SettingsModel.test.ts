// WHY: SettingsModel is the sync snapshot behind declarative settings; these tests
// pin its action ordering, refresh semantics and error handling using plain fakes.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SettingsModel, type SettingsModelDeps } from "../../src/settings/SettingsModel";
import { log } from "../../src/util/logger";
import type { Rule, RuleId } from "../../src/domain/rule";
import type { GlobalSettings } from "../../src/types";

const imp = { id: "i1", name: "Imp", direction: "import" } as unknown as Rule;
const exp = { id: "e1", name: "Exp", direction: "export" } as unknown as Rule;

function setup(opts: { enablement?: Record<string, boolean> } = {}) {
	const calls: string[] = [];
	const gs = { debugLogging: false } as unknown as GlobalSettings;
	const deps = {
		ruleStore: {
			list: vi.fn(() => {
				calls.push("list");
				return [imp, exp] as readonly Rule[];
			}),
			remove: vi.fn(async () => {
				calls.push("remove");
			}),
		},
		deviceStore: {
			enablementSnapshot: vi.fn(async () => ({ i1: true, ...opts.enablement }) as Record<RuleId, boolean>),
			setEnabled: vi.fn(async () => {
				calls.push("setEnabled");
			}),
			removeRule: vi.fn(async () => {
				calls.push("removeRule");
			}),
		},
		scheduler: {
			onRuleChanged: vi.fn(async () => {
				calls.push("onRuleChanged");
			}),
			onRuleRemoved: vi.fn(() => {
				calls.push("onRuleRemoved");
			}),
			runOnce: vi.fn(async () => {
				calls.push("runOnce");
			}),
		},
		notices: { transient: vi.fn() },
		getGlobalSettings: () => gs,
	} satisfies SettingsModelDeps;
	const model = new SettingsModel(deps);
	const onChange = vi.fn(() => {
		calls.push("onChange");
	});
	model.onChange = onChange;
	return { model, deps, calls, gs, onChange };
}

describe("SettingsModel", () => {
	let errSpy: ReturnType<typeof vi.spyOn>;
	beforeEach(() => {
		errSpy = vi.spyOn(log, "error").mockImplementation(() => {});
	});
	afterEach(() => errSpy.mockRestore());

	it("syncGlobalSettings re-reads global settings synchronously without onChange", async () => {
		const { model, deps, onChange } = setup();
		await model.load();
		const next = { debugLogging: true } as unknown as GlobalSettings;
		const listCalls = deps.ruleStore.list.mock.calls.length;
		(deps as { getGlobalSettings: () => GlobalSettings }).getGlobalSettings = () => next;
		const result: unknown = model.syncGlobalSettings();
		expect(result).toBeUndefined();
		expect(model.globalSettings).toBe(next);
		expect(onChange).not.toHaveBeenCalled();
		expect(deps.ruleStore.list.mock.calls.length).toBe(listCalls);
	});

	it("load fills settings, rules by direction and enablement (absent -> false)", async () => {
		const { model, gs } = setup();
		await model.load();
		expect(model.globalSettings).toBe(gs);
		expect(model.rules("import")).toEqual([imp]);
		expect(model.rules("export")).toEqual([exp]);
		expect(model.isEnabled("i1" as RuleId)).toBe(true);
		expect(model.isEnabled("e1" as RuleId)).toBe(false);
	});

	it("refresh re-reads and calls onChange once", async () => {
		const { model, deps, onChange } = setup();
		await model.load();
		await model.refresh();
		expect(deps.deviceStore.enablementSnapshot).toHaveBeenCalledTimes(2);
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	it("getters are pure", async () => {
		const { model, deps } = setup();
		await model.load();
		const before = [deps.ruleStore.list.mock.calls.length, deps.deviceStore.enablementSnapshot.mock.calls.length];
		model.rules("import");
		model.isEnabled("i1" as RuleId);
		void model.globalSettings;
		expect([deps.ruleStore.list.mock.calls.length, deps.deviceStore.enablementSnapshot.mock.calls.length]).toEqual(before);
		expect(deps.scheduler.onRuleChanged).not.toHaveBeenCalled();
	});

	it("setEnabled: store, scheduler, refresh", async () => {
		const { model, deps, calls } = setup();
		await model.load();
		calls.length = 0;
		await model.actions.setEnabled(imp, false);
		expect(deps.deviceStore.setEnabled).toHaveBeenCalledWith("i1", false);
		expect(calls).toEqual(["setEnabled", "onRuleChanged", "list", "onChange"]);
	});

	it("deleteRule: remove, removeRule, onRuleRemoved, refresh", async () => {
		const { model, deps, calls } = setup();
		await model.load();
		calls.length = 0;
		await model.actions.deleteRule(imp);
		expect(deps.ruleStore.remove).toHaveBeenCalledWith("i1");
		expect(deps.scheduler.onRuleRemoved).toHaveBeenCalledWith("i1");
		expect(calls).toEqual(["remove", "removeRule", "onRuleRemoved", "list", "onChange"]);
	});

	it("afterEditorSave(rule) notifies scheduler then refreshes", async () => {
		const { model, calls } = setup();
		await model.load();
		calls.length = 0;
		await model.actions.afterEditorSave(imp);
		expect(calls).toEqual(["onRuleChanged", "list", "onChange"]);
	});

	it("afterEditorSave(undefined) only refreshes", async () => {
		const { model, deps } = setup();
		await model.load();
		await model.actions.afterEditorSave(undefined);
		expect(deps.scheduler.onRuleChanged).not.toHaveBeenCalled();
		expect(deps.scheduler.onRuleRemoved).not.toHaveBeenCalled();
		expect(deps.scheduler.runOnce).not.toHaveBeenCalled();
	});

	it("runOnce shows notice, runs scheduler, does not refresh", async () => {
		const { model, deps, onChange } = setup();
		await model.load();
		await model.actions.runOnce(imp, false);
		await model.actions.runOnce(imp, true);
		expect(deps.notices.transient).toHaveBeenNthCalledWith(1, "Running rule 'Imp'…");
		expect(deps.notices.transient).toHaveBeenNthCalledWith(2, "Dry-running rule 'Imp'…");
		expect(deps.scheduler.runOnce).toHaveBeenNthCalledWith(1, "i1", { dryRun: false });
		expect(deps.scheduler.runOnce).toHaveBeenNthCalledWith(2, "i1", { dryRun: true });
		expect(onChange).not.toHaveBeenCalled();
	});

	it("rejected store write logs, notifies and still refreshes", async () => {
		const { model, deps, onChange } = setup();
		await model.load();
		deps.deviceStore.setEnabled.mockRejectedValueOnce(new Error("disk full"));
		await model.actions.setEnabled(imp, true);
		expect(errSpy).toHaveBeenCalled();
		expect(deps.notices.transient).toHaveBeenCalledWith("Couldn't save settings: disk full");
		expect(deps.scheduler.onRuleChanged).not.toHaveBeenCalled();
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	it("failed delete logs, notifies and refreshes", async () => {
		const { model, deps, onChange } = setup();
		await model.load();
		deps.ruleStore.remove.mockRejectedValueOnce("boom");
		await model.actions.deleteRule(imp);
		expect(deps.notices.transient).toHaveBeenCalledWith("Couldn't save settings: boom");
		expect(deps.scheduler.onRuleRemoved).not.toHaveBeenCalled();
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	it("failed runOnce logs and notifies without refresh", async () => {
		const { model, deps, onChange } = setup();
		await model.load();
		deps.scheduler.runOnce.mockRejectedValueOnce(new Error("nope"));
		await model.actions.runOnce(imp, false);
		expect(errSpy).toHaveBeenCalled();
		expect(deps.notices.transient).toHaveBeenCalledWith("Couldn't run rule 'Imp': nope");
		expect(onChange).not.toHaveBeenCalled();
	});

	it("overlapping refreshes: stale one skips assignment and onChange", async () => {
		const { model, deps, onChange } = setup();
		await model.load();
		let releaseFirst: (v: Record<RuleId, boolean>) => void = () => {};
		deps.deviceStore.enablementSnapshot
			.mockImplementationOnce(() => new Promise((r) => (releaseFirst = r)))
			.mockResolvedValueOnce({ e1: true } as Record<RuleId, boolean>);
		const first = model.refresh();
		const second = model.refresh();
		await second;
		releaseFirst({ i1: true } as Record<RuleId, boolean>);
		await first;
		expect(model.isEnabled("e1" as RuleId)).toBe(true);
		expect(model.isEnabled("i1" as RuleId)).toBe(false);
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	it("rejected refresh after a mutation is reported, not thrown", async () => {
		const { model, deps } = setup();
		await model.load();
		deps.deviceStore.enablementSnapshot.mockRejectedValueOnce(new Error("io"));
		await expect(model.actions.setEnabled(imp, true)).resolves.toBeUndefined();
		expect(deps.notices.transient).toHaveBeenCalledWith("Couldn't refresh settings: io");
		expect(errSpy).toHaveBeenCalled();
	});

	it("throwing onChange after a mutation is reported, not thrown", async () => {
		const { model, deps } = setup();
		await model.load();
		model.onChange = () => {
			throw new Error("ui");
		};
		await expect(model.actions.afterEditorSave(undefined)).resolves.toBeUndefined();
		expect(deps.notices.transient).toHaveBeenCalledWith("Couldn't refresh settings: ui");
	});

	it("load and refresh reject to the caller when a dep rejects", async () => {
		const { model, deps } = setup();
		deps.deviceStore.enablementSnapshot.mockRejectedValueOnce(new Error("x"));
		await expect(model.load()).rejects.toThrow("x");
		deps.deviceStore.enablementSnapshot.mockRejectedValueOnce(new Error("y"));
		await expect(model.refresh()).rejects.toThrow("y");
	});

	it("setEnabled: scheduler failure after successful write gets reschedule notice and refreshes", async () => {
		const { model, deps, onChange } = setup();
		await model.load();
		deps.scheduler.onRuleChanged.mockRejectedValueOnce(new Error("timer"));
		await model.actions.setEnabled(imp, true);
		expect(deps.notices.transient).toHaveBeenCalledWith("Saved, but couldn't reschedule rule 'Imp': timer");
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	it("afterEditorSave: scheduler failure gets reschedule notice", async () => {
		const { model, deps, onChange } = setup();
		await model.load();
		deps.scheduler.onRuleChanged.mockRejectedValueOnce(new Error("timer"));
		await model.actions.afterEditorSave(imp);
		expect(deps.notices.transient).toHaveBeenCalledWith("Saved, but couldn't reschedule rule 'Imp': timer");
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	it("refresh picks up a changed global settings object", async () => {
		const { model, deps, gs } = setup();
		await model.load();
		const next = { debugLogging: true } as unknown as GlobalSettings;
		deps.getGlobalSettings = () => next;
		await model.refresh();
		expect(model.globalSettings).toBe(next);
		expect(model.globalSettings).not.toBe(gs);
	});

	it("deleteRule: scheduler failure after successful delete gets unschedule notice and refreshes", async () => {
		const { model, deps, onChange } = setup();
		await model.load();
		deps.scheduler.onRuleRemoved.mockImplementationOnce(() => {
			throw new Error("timer");
		});
		await model.actions.deleteRule(imp);
		expect(deps.ruleStore.remove).toHaveBeenCalledWith("i1");
		expect(deps.deviceStore.removeRule).toHaveBeenCalledWith("i1");
		expect(errSpy).toHaveBeenCalled();
		expect(deps.notices.transient).toHaveBeenCalledWith("Deleted, but couldn't unschedule rule 'Imp': timer");
		expect(onChange).toHaveBeenCalledTimes(1);
	});
});
