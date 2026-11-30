// WHY this file exists:
// Definition builders are pure functions of a SettingsContext. This type-only
// module is the single seam between the builders and everything they need from
// the plugin (app, model snapshot, notices, modals, saves, audit helpers), so
// builders stay testable with a plain fake and main.ts wires the real thing once.

import type { App } from "obsidian";
import type { Rule } from "../../domain/rule";
import type { GlobalSettings } from "../../types";
import type { SettingsModel } from "../SettingsModel";

export type RuleDirection = Rule["direction"];

export interface SettingsContext {
	app: App;
	model: SettingsModel;
	notices: { transient(message: string): void };
	confirm(message: string, confirmLabel?: string): Promise<boolean>;
	/** Opens the rule editor modal, then refreshes the model via actions.afterEditorSave. */
	openEditor(direction: RuleDirection, rule?: Rule): Promise<void>;
	confirmDelete(rule: Rule): Promise<void>;
	saveGlobalSettings(next: GlobalSettings): Promise<void>;
	audit: {
		filePresent(): Promise<boolean>;
		currentMonthPath(): string;
		openInDefaultApp(absPath: string): Promise<void>;
		purgeAll(): Promise<void>;
	};
}
