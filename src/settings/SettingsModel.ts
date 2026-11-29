// WHY this file exists:
// Declarative settings definitions must be built synchronously with no I/O
// (SDD ADR-1). SettingsModel holds a sync snapshot (global settings, rules,
// per-device enablement) and owns every mutation, so the tab only reads the
// snapshot and calls `actions.*`. Each action refreshes the snapshot and
// triggers `onChange` (tab.update()) so lists and counts stay current.
// Global settings stay owned by main.ts; the model only reads them on refresh.

import type { Rule, RuleId } from "../domain/rule";
import type { GlobalSettings } from "../types";
import { log } from "../util/logger";

export interface SettingsModelDeps {
	ruleStore: {
		list(): readonly Rule[];
		remove(id: RuleId): Promise<unknown>;
	};
	deviceStore: {
		enablementSnapshot(): Promise<Readonly<Record<RuleId, boolean>>>;
		setEnabled(id: RuleId, enabled: boolean): Promise<void>;
		removeRule(id: RuleId): Promise<void>;
	};
	scheduler: {
		onRuleChanged(rule: Rule): Promise<void>;
		onRuleRemoved(id: RuleId): void;
		runOnce(id: RuleId, opts: { dryRun: boolean }): Promise<void>;
	};
	notices: { transient(message: string): void };
	getGlobalSettings: () => GlobalSettings;
}

export class SettingsModel {
	/** Set by the settings tab to `() => tab.update()`. */
	onChange: () => void = () => {};

	private globals: GlobalSettings;
	private ruleList: readonly Rule[] = [];
	private enablement: Readonly<Record<RuleId, boolean>> = {};

	constructor(private readonly deps: SettingsModelDeps) {
		this.globals = deps.getGlobalSettings();
	}

	get globalSettings(): GlobalSettings {
		return this.globals;
	}

	async load(): Promise<void> {
		await this.readSnapshot();
	}

	async refresh(): Promise<void> {
		await this.readSnapshot();
		this.onChange();
	}

	rules(direction: "import" | "export"): readonly Rule[] {
		return this.ruleList.filter((r) => r.direction === direction);
	}

	/** Default-deny: a rule absent from the enablement map is disabled. */
	isEnabled(id: RuleId): boolean {
		return this.enablement[id] === true;
	}

	readonly actions = {
		setEnabled: (rule: Rule, enabled: boolean): Promise<void> =>
			this.mutate(async () => {
				await this.deps.deviceStore.setEnabled(rule.id, enabled);
				await this.deps.scheduler.onRuleChanged(rule);
			}),

		deleteRule: (rule: Rule): Promise<void> =>
			this.mutate(async () => {
				await this.deps.ruleStore.remove(rule.id);
				await this.deps.deviceStore.removeRule(rule.id);
				this.deps.scheduler.onRuleRemoved(rule.id);
			}),

		afterEditorSave: (rule: Rule | undefined): Promise<void> =>
			this.mutate(async () => {
				if (rule) await this.deps.scheduler.onRuleChanged(rule);
			}),

		runOnce: async (rule: Rule, dryRun: boolean): Promise<void> => {
			const prefix = dryRun ? "Dry-running" : "Running";
			this.deps.notices.transient(`${prefix} rule '${rule.name}'…`);
			try {
				await this.deps.scheduler.runOnce(rule.id, { dryRun });
			} catch (err) {
				this.report(err, `Couldn't run rule '${rule.name}'`);
			}
		},
	};

	/** Runs a write; on failure logs + notifies. Always refreshes to persisted state. */
	private async mutate(write: () => Promise<void>): Promise<void> {
		try {
			await write();
		} catch (err) {
			this.report(err, "Couldn't save settings");
		}
		await this.refresh();
	}

	private report(err: unknown, message: string): void {
		log.error("Settings action failed", err);
		const reason = err instanceof Error ? err.message : String(err);
		this.deps.notices.transient(`${message}: ${reason}`);
	}

	private async readSnapshot(): Promise<void> {
		this.globals = this.deps.getGlobalSettings();
		this.ruleList = this.deps.ruleStore.list();
		this.enablement = await this.deps.deviceStore.enablementSnapshot();
	}
}
