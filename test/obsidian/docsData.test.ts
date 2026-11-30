import { describe, expect, it } from "vitest";
import { validateRule } from "../../src/domain/rule";
import { DOCS_DEVICE, DOCS_RULES, docsVaultFiles } from "./docsData";

const DATA = "Hakobi/.obsidian/plugins/miyo-hakobi/data.json";

describe("docsVaultFiles", () => {
	const files = docsVaultFiles();

	it("writes a data.json whose every rule passes the plugin's own validation", () => {
		const data = JSON.parse(files[DATA] ?? "{}") as { schemaVersion: number; rules: unknown[] };
		expect(data.schemaVersion).toBe(1);
		expect(data.rules.length).toBeGreaterThan(0);
		for (const rule of data.rules) expect(validateRule(rule).ok, JSON.stringify(rule)).toBe(true);
	});

	it("covers every rule shape the docs show: import plus folder, tag and note export", () => {
		const shapes = DOCS_RULES.map((r) => (r.direction === "import" ? "import" : r.sourceType));
		expect(new Set(shapes)).toEqual(new Set(["import", "folder", "tag", "note"]));
	});

	it("enables every rule on this device but one, so the off count shows", () => {
		const device = JSON.parse(files[DOCS_DEVICE] ?? "{}") as { ruleEnablement: Record<string, boolean> };
		const off = DOCS_RULES.filter((r) => device.ruleEnablement[r.id] !== true);
		expect(off).toHaveLength(1);
	});

	it("uses only placeholder paths, never the machine running the tool", () => {
		for (const rule of DOCS_RULES) {
			const external = rule.direction === "import" ? rule.sourcePath : rule.destinationPath;
			expect(external.startsWith("/Users/you/")).toBe(true);
		}
	});

	it("holds the vault notes the export rules point at", () => {
		const notes = Object.keys(files).filter((f) => f.endsWith(".md"));
		for (const rule of DOCS_RULES) {
			if (rule.direction !== "export") continue;
			if (rule.sourceType === "folder") expect(notes.some((n) => n.startsWith(`Hakobi/${rule.sourceVaultPath}/`))).toBe(true);
			if (rule.sourceType === "note") expect(notes).toContain(`Hakobi/${rule.sourceVaultNotePath}`);
			if (rule.sourceType === "tag") expect(notes.some((n) => rule.tags.some((t) => (files[n] ?? "").includes(t)))).toBe(true);
		}
	});

	it("starts Obsidian in the light theme", () => {
		expect(JSON.parse(files["Hakobi/.obsidian/appearance.json"] ?? "{}")).toEqual({ theme: "moonstone" });
	});
});
