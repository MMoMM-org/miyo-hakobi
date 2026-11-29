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

const SAVE_FAILED = "Couldn't save settings";

export class SettingsModel {
	/** Set by the settings tab to `() => tab.update()`. */
	onChange: () => void = () => {};

	private globals: GlobalSettings;
	private readSeq = 0;
	private ruleList: readonly Rule[] = [];
	private enablement: Readonly<Record<RuleId, boolean>> = {};

	constructor(private readonly deps: SettingsModelDeps) {
		// Read eagerly so the getter is valid even before load().
		this.globals = deps.getGlobalSettings();
	}

	get globalSettings(): GlobalSettings {
		return this.globals;
	}

	async load(): Promise<void> {
		await this.readSnapshot();
	}

	async refresh(): Promise<void> {
		if (await this.readSnapshot()) this.onChange();
	}

	/**
	 * Re-reads global settings into the snapshot without onChange. Control
	 * changes alter no structure, so the tab must not re-render (focus stays
	 * in the edited field; SDD Complex Logic).
	 */
	syncGlobalSettings(): void {
		this.globals = this.deps.getGlobalSettings();
	}

	rules(direction: "import" | "export"): readonly Rule[] {
		return this.ruleList.filter((r) => r.direction === direction);
	}

	/** Default-deny: a rule absent from the enablement map is disabled. */
	isEnabled(id: RuleId): boolean {
		return this.enablement[id] === true;
	}

	readonly actions = {
		setEnabled: async (rule: Rule, enabled: boolean): Promise<void> => {
			const saved = await this.attempt(
				() => this.deps.deviceStore.setEnabled(rule.id, enabled),
				SAVE_FAILED,
			);
			if (saved) await this.reschedule(() => this.deps.scheduler.onRuleChanged(rule), rule);
			await this.refreshQuietly();
		},

		deleteRule: async (rule: Rule): Promise<void> => {
			const saved = await this.attempt(async () => {
				await this.deps.ruleStore.remove(rule.id);
				await this.deps.deviceStore.removeRule(rule.id);
			}, SAVE_FAILED);
			if (saved) {
				await this.attempt(
					() => this.deps.scheduler.onRuleRemoved(rule.id),
					`Deleted, but couldn't unschedule rule '${rule.name}'`,
				);
			}
			await this.refreshQuietly();
		},

		afterEditorSave: async (rule: Rule | undefined): Promise<void> => {
			if (rule) await this.reschedule(() => this.deps.scheduler.onRuleChanged(rule), rule);
			await this.refreshQuietly();
		},

		runOnce: async (rule: Rule, dryRun: boolean): Promise<void> => {
			const prefix = dryRun ? "Dry-running" : "Running";
			this.deps.notices.transient(`${prefix} rule '${rule.name}'…`);
			await this.attempt(
				() => this.deps.scheduler.runOnce(rule.id, { dryRun }),
				`Couldn't run rule '${rule.name}'`,
			);
		},
	};

	private reschedule(call: () => unknown, rule: Rule): Promise<boolean> {
		return this.attempt(call, `Saved, but couldn't reschedule rule '${rule.name}'`);
	}

	/** Runs a step; on failure logs + notifies "{message}: {reason}". Returns success. */
	private async attempt(step: () => unknown, message: string): Promise<boolean> {
		try {
			await step();
			return true;
		} catch (err) {
			log.error(message, err);
			const reason = err instanceof Error ? err.message : String(err);
			this.deps.notices.transient(`${message}: ${reason}`);
			return false;
		}
	}

	/** Actions must never reject: a failed refresh is reported instead. */
	private async refreshQuietly(): Promise<void> {
		await this.attempt(() => this.refresh(), "Couldn't refresh settings");
	}

	/**
	 * Reads everything into locals, then assigns together with no await between.
	 * Returns false when a newer read started meanwhile (stale result dropped).
	 */
	private async readSnapshot(): Promise<boolean> {
		const token = ++this.readSeq;
		const rules = this.deps.ruleStore.list();
		const enablement = await this.deps.deviceStore.enablementSnapshot();
		if (token !== this.readSeq) return false;
		// Read after the await: the getter is live, so a syncGlobalSettings()
		// during the await is never overwritten with an older object.
		this.globals = this.deps.getGlobalSettings();
		this.ruleList = rules;
		this.enablement = enablement;
		return true;
	}
}
