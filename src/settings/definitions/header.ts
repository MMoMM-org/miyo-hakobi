// WHY this file exists:
// The brand header is the first declarative row of the settings tab. It must be
// kept out of search and must never duplicate when the host re-renders the row
// (re-render, page round trip), so it wipes its row before rendering.

import type { SettingDefinitionItem } from "obsidian";
import type { HeaderSection } from "../HeaderSection";

export function headerItem(header: HeaderSection): SettingDefinitionItem {
	return {
		name: "Hakobi",
		searchable: false,
		// Block body: never return the Setting (CON-5, crashes 1.13 page switching).
		render: (setting) => {
			// Setting.clear() only empties the control element, so wipe the row itself.
			setting.settingEl.empty();
			setting.settingEl.addClass("hakobi-settings-header");
			header.render(setting.settingEl);
		},
	};
}
