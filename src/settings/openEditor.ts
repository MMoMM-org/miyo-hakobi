// WHY this file exists:
// SettingsContext.openEditor is called fire-and-forget from definition
// callbacks (`void ctx.openEditor(...)`), so it must never reject. This builder
// joins the rule editor modal to the model's afterEditorSave and turns any
// failure into a log line plus a notice, testable without main.ts.

import type { Rule } from "../domain/rule";
import { log } from "../util/logger";
import type { RuleDirection, SettingsContext } from "./definitions/context";

export interface OpenEditorDeps {
	open(direction: RuleDirection, rule?: Rule): Promise<Rule | undefined>;
	afterEditorSave(saved: Rule | undefined): Promise<void>;
	notices: { transient(message: string): void };
}

export function buildOpenEditor(deps: OpenEditorDeps): SettingsContext["openEditor"] {
	return async (direction, rule) => {
		try {
			const saved = await deps.open(direction, rule);
			await deps.afterEditorSave(saved);
		} catch (err) {
			log.error("Couldn't open rule editor", err);
			const reason = err instanceof Error ? err.message : String(err);
			deps.notices.transient(`Couldn't open rule editor: ${reason}`);
		}
	};
}
