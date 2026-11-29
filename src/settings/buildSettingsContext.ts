// WHY this file exists:
// main.ts stays wiring-only, so the SettingsContext (the seam every settings
// definition builder reads) is assembled here from plain deps. It owns the
// global-settings save wrapper: set the live settings first (so a following
// control save builds on them), persist, then run the best-effort rotation
// check with the new audit limits.

import type { App } from "obsidian";
import { ConfirmModal } from "../ui/ConfirmModal";
import type { GlobalSettings } from "../types/index";
import { confirmDeleteRule } from "./definitions/rules";
import type { SettingsContext } from "./definitions/context";
import { RuleEditorModal, type RuleEditors } from "./editor/RuleEditorModal";
import { buildOpenEditor } from "./openEditor";
import type { SettingsModel } from "./SettingsModel";

export interface SettingsContextDeps {
	app: App;
	model: SettingsModel;
	notices: SettingsContext["notices"];
	editors: RuleEditors;
	/** Assigns the plugin's in-memory settings (read live by NodeFs, runners, logger). */
	setLiveSettings(settings: GlobalSettings): void;
	persistSettings(settings: GlobalSettings): Promise<void>;
	rotate(opts: { maxBytes: number; retentionDays: number }): Promise<unknown>;
	audit: SettingsContext["audit"];
}

export function buildSettingsContext(deps: SettingsContextDeps): SettingsContext {
	const { app, model, notices, editors } = deps;
	const ctx: SettingsContext = {
		app,
		model,
		notices,
		confirm: (message, confirmLabel) => new ConfirmModal(app, message, { confirmLabel }).show(),
		openEditor: buildOpenEditor({
			open: (direction, rule) => RuleEditorModal.open(app, direction, editors, rule),
			afterEditorSave: (saved) => model.actions.afterEditorSave(saved),
			notices,
		}),
		confirmDelete: (rule) => confirmDeleteRule(ctx, rule),
		saveGlobalSettings: async (settings) => {
			deps.setLiveSettings(settings);
			await deps.persistSettings(settings);
			// Best-effort: a missing audit directory must not fail the save.
			deps.rotate({ maxBytes: settings.auditMaxBytes, retentionDays: settings.auditRetentionDays }).catch(() => undefined);
		},
		audit: deps.audit,
	};
	return ctx;
}
