/**
 * SettingsTab — the declarative Hakobi settings tab (spec 003).
 *
 * WHY this file exists:
 * Obsidian 1.13 renders and searches a tab from `getSettingDefinitions()`.
 * This class only composes the pure definition builders over the synchronous
 * SettingsModel snapshot, sets the sidebar icon, and maps control values
 * through the CONTROL_KEYS table to the main.ts save wrapper. Structural
 * changes re-render via model.onChange; control changes only sync the snapshot. It does not
 * override `display()`: the host renders the definitions itself (SDD ADR-1,
 * ADR-2, CON-2).
 *
 * Refs: SDD/Internal API Changes (HakobiSettingsTab), SDD/ADR-2, SDD/ADR-6.
 */

import { type App, type Plugin, PluginSettingTab, type SettingDefinitionItem } from "obsidian";

import { CONTROL_KEYS, isControlKey, type ControlKey } from "./controlValues";
import { HAKOBI_ICON_ID } from "./icon";
import { auditLogGroup } from "./definitions/auditLog";
import { developerGroup } from "./definitions/developer";
import { generalItems } from "./definitions/general";
import { headerItem } from "./definitions/header";
import { rulesGroup } from "./definitions/rules";
import type { SettingsContext } from "./definitions/context";
import type { HeaderSection } from "./HeaderSection";
import type { SettingsModel } from "./SettingsModel";
import type { GlobalSettings } from "../types/index";
import { log } from "../util/logger";

export interface SettingsTabDeps {
	model: SettingsModel;
	ctx: SettingsContext;
	header: HeaderSection;
}

// Widened view of a control-key entry: the host hands back `unknown` values,
// and every definition binds a key to a control of the matching kind.
type AnyControlKey = Omit<ControlKey, "toDisplay" | "fromDisplay"> & {
	toDisplay(gs: GlobalSettings): unknown;
	fromDisplay(gs: GlobalSettings, value: never): GlobalSettings;
};

export class HakobiSettingsTab extends PluginSettingTab {
	private readonly deps: SettingsTabDeps;

	constructor(app: App, plugin: Plugin, deps: SettingsTabDeps) {
		super(app, plugin);
		this.deps = deps;
		this.icon = HAKOBI_ICON_ID;
		deps.model.onChange = () => this.update();
		// Detach on unload so an in-flight refresh can't update a dead tab.
		plugin.register(() => {
			deps.model.onChange = () => {};
		});
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const { ctx, header } = this.deps;
		return [headerItem(header), ...generalItems(ctx), rulesGroup(ctx), auditLogGroup(ctx), developerGroup(ctx)];
	}

	/** Unknown keys return `undefined` (no control of ours uses them). */
	getControlValue(key: string): unknown {
		if (!isControlKey(key)) return undefined;
		const entry: AnyControlKey = CONTROL_KEYS[key];
		return entry.toDisplay(this.deps.model.globalSettings);
	}

	/**
	 * Unknown keys are logged and ignored rather than thrown: this runs inside
	 * Obsidian's control handler, where a throw would surface as an unhandled
	 * rejection. Save failures are reported with a notice; the promise never rejects.
	 */
	async setControlValue(key: string, value: unknown): Promise<void> {
		if (!isControlKey(key)) {
			log.error(`[Hakobi] setControlValue: unknown control key '${key}'`);
			return;
		}
		const { model, ctx } = this.deps;
		const entry: AnyControlKey = CONTROL_KEYS[key];
		try {
			// Build from the LIVE settings: a previous save may still be awaiting
			// its persist, and the snapshot would drop that change (lost update).
			model.syncGlobalSettings();
			// `as never` is safe: each definition binds its key to a control of the
			// matching kind, so the host hands back the value type fromDisplay expects.
			await ctx.saveGlobalSettings(entry.fromDisplay(model.globalSettings, value as never));
		} catch (err) {
			log.error("Couldn't save settings", err);
			const reason = err instanceof Error ? err.message : String(err);
			ctx.notices.transient(`Couldn't save settings: ${reason}`);
		} finally {
			// No refresh()/update(): a control change alters no structure, and a
			// re-render would steal focus from the field being edited (SDD).
			model.syncGlobalSettings();
		}
	}
}
