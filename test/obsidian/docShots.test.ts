import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DOCS_RULES } from "./docsData";
import {
	closeAllSnippet,
	DOC_SHOTS,
	dialogShownSnippet,
	editRuleSnippet,
	grownHeight,
	lightThemeSnippet,
	markedSnippet,
	openPageSnippet,
	openSettingsSnippet,
	parseShotArgs,
	probeRegionSnippet,
	rowShownSnippet,
	textLiteral,
	unmarkSnippet,
} from "./docShots";

const REPO = path.resolve(__dirname, "../..");
const NAMES = DOC_SHOTS.map((s) => s.name);

/** Parses a snippet as a JS expression without running it. */
function parses(snippet: string): void {
	// eslint-disable-next-line @typescript-eslint/no-implied-eval -- syntax check only; the function is never called
	expect(() => new Function(`return (${snippet});`)).not.toThrow();
}

describe("DOC_SHOTS", () => {
	it("has unique names, each an image the docs already reference", () => {
		expect(new Set(NAMES).size).toBe(NAMES.length);
		const docs = ["README.md", "docs/configuration.md"].map((f) => readFileSync(path.join(REPO, f), "utf8")).join("\n");
		for (const name of NAMES) {
			expect(existsSync(path.join(REPO, "assets", `${name}.png`)), name).toBe(true);
			expect(docs, name).toContain(`${name}.png`);
		}
	});

	it("edits only rules of the docs vault, on the page of their direction", () => {
		for (const shot of DOC_SHOTS.filter((s) => s.edit !== undefined)) {
			const rule = DOCS_RULES.find((r) => r.name === shot.edit);
			expect(rule, shot.name).toBeDefined();
			expect(shot.page).toBe(rule?.direction === "import" ? "Import rules" : "Export rules");
			expect(shot.region).toBe("dialog");
		}
	});

	it("shows each export source type once in the editor", () => {
		const types = DOC_SHOTS.flatMap((s) => {
			const r = DOCS_RULES.find((x) => x.name === s.edit);
			return r?.direction === "export" ? [r.sourceType] : [];
		});
		expect(types.sort()).toEqual(["folder", "note", "tag"]);
	});
});

describe("parseShotArgs", () => {
	it("takes all shots without arguments", () => {
		expect(parseShotArgs([], NAMES)).toEqual({ only: null });
	});

	it("accepts --only with a list, inline or separate, de-duplicated", () => {
		expect(parseShotArgs(["--only", "hakobi_import_rule,hakobi_import_rule"], NAMES)).toEqual({ only: ["hakobi_import_rule"] });
		expect(parseShotArgs(["--only=hakobi_general_settings", "--only", "hakobi_import_rule"], NAMES)).toEqual({ only: ["hakobi_general_settings", "hakobi_import_rule"] });
	});

	it("rejects unknown names, unknown arguments and an empty --only", () => {
		expect(() => parseShotArgs(["--only", "nope"], NAMES)).toThrow(/Unknown shot "nope". Valid names: hakobi_general_settings/);
		expect(() => parseShotArgs(["--keep"], NAMES)).toThrow(/Unknown argument "--keep"/);
		expect(() => parseShotArgs(["--only"], NAMES)).toThrow(/--only needs shot names/);
	});
});

describe("textLiteral", () => {
	it("quotes plain UI text", () => {
		expect(textLiteral("Import rules")).toBe('"Import rules"');
	});

	it("refuses text that would need escaping", () => {
		for (const bad of ['a"b', "a\\b", "a\nb", "a`b", "a'b", "${x}", ""]) expect(() => textLiteral(bad)).toThrow(/Not a plain UI text/);
	});
});

describe("snippets", () => {
	it("are valid JS expressions", () => {
		for (const s of [
			closeAllSnippet(),
			openSettingsSnippet(),
			rowShownSnippet("Import rules"),
			openPageSnippet("Export rules"),
			editRuleSnippet("Voice memos"),
			dialogShownSnippet(),
			probeRegionSnippet("settings", "tok-1"),
			probeRegionSnippet("settings-content", "tok-1"),
			probeRegionSnippet("dialog", "tok-1"),
			markedSnippet("tok-1"),
			unmarkSnippet(),
			lightThemeSnippet(),
		])
			parses(s);
	});

	it("open Hakobi's tab and target rows by their exact name", () => {
		expect(openSettingsSnippet()).toContain('openTabById("miyo-hakobi")');
		expect(openPageSnippet("Export rules")).toContain('=== "Export rules"');
		expect(editRuleSnippet("Reading list")).toContain('[aria-label="Edit"]');
	});

	it("trim only settings pages to their content and measure the tab's scroller", () => {
		expect(probeRegionSnippet("settings-content", "tok-1")).toContain("if (true)");
		expect(probeRegionSnippet("settings", "tok-1")).toContain("if (false)");
		expect(probeRegionSnippet("settings", "tok-1")).toContain('el.querySelector(".vertical-tab-content") ||');
	});

	it("refuse names that are not plain text", () => {
		expect(() => editRuleSnippet('x"); evil(); ("')).toThrow(/Not a plain UI text/);
		expect(() => probeRegionSnippet("dialog", "bad token!")).toThrow(/Not a plain UI text/);
	});
});

describe("grownHeight", () => {
	it("keeps the base height without overflow", () => {
		expect(grownHeight(900, 0, 2000)).toBe(900);
	});

	it("grows by the overflow plus a margin, up to the cap", () => {
		expect(grownHeight(900, 100, 2000)).toBe(1024);
		expect(grownHeight(900, 5000, 2000)).toBe(2000);
	});
});
