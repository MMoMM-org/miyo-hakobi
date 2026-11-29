import { beforeEach, describe, expect, it, vi } from "vitest";
import { addIcon } from "obsidian";
import {
	HAKOBI_ICON_ID,
	HAKOBI_ICON_SVG,
	registerHakobiIcon,
} from "../../src/settings/icon";

vi.mock("obsidian", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	addIcon: vi.fn(),
}));

describe("Hakobi icon", () => {
	beforeEach(() => {
		vi.mocked(addIcon).mockClear();
	});

	it("uses the plugin id as icon id", () => {
		expect(HAKOBI_ICON_ID).toBe("miyo-hakobi");
	});

	it("is a complete 100x100 svg element", () => {
		expect(HAKOBI_ICON_SVG).toMatch(
			/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 100"[^>]*>[\s\S]*<\/svg>$/,
		);
	});

	it("follows the theme colour and has no hard-coded colours", () => {
		expect(HAKOBI_ICON_SVG).toContain('stroke="currentColor"');
		expect(HAKOBI_ICON_SVG).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
		expect(HAKOBI_ICON_SVG).not.toMatch(/rgb|hsl/i);
		expect(HAKOBI_ICON_SVG).not.toMatch(/(fill|stroke)="(?!none|currentColor)/);
	});

	it("contains no scripts, event handlers or external references", () => {
		expect(HAKOBI_ICON_SVG).not.toMatch(/<script/i);
		expect(HAKOBI_ICON_SVG).not.toMatch(/\son\w+=/i);
		expect(HAKOBI_ICON_SVG).not.toMatch(/href=|url\(|<text|<image/i);
	});

	it("registerHakobiIcon registers the icon exactly once", () => {
		registerHakobiIcon();
		expect(addIcon).toHaveBeenCalledTimes(1);
		expect(addIcon).toHaveBeenCalledWith(HAKOBI_ICON_ID, HAKOBI_ICON_SVG);
	});
});
