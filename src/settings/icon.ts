// WHY: Hakobi needs its own settings-sidebar icon (SDD ADR-7) so the tab is
// recognisable and follows the theme colour. The glyph is a hand-authored,
// monochrome ferry-on-a-wave drawn with `currentColor` strokes, registered
// once in onload before the settings tab is added.
import { addIcon } from "obsidian";

export const HAKOBI_ICON_ID = "miyo-hakobi";

// Lucide-style: 100x100 viewBox, stroke 8, round caps/joins, no fills.
// Cabin + funnel on top, trapezoid hull, one wave line below the hull.
export const HAKOBI_ICON_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">' +
	'<path d="M12 52 H88 L78 74 H22 Z"/>' +
	'<path d="M30 52 V34 H70 V52"/>' +
	'<path d="M50 34 V18 H58"/>' +
	'<path d="M8 90 q10.5 -10 21 0 t21 0 t21 0 t21 0"/>' +
	"</svg>";

export function registerHakobiIcon(): void {
	addIcon(HAKOBI_ICON_ID, HAKOBI_ICON_SVG);
}
