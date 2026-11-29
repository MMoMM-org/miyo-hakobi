// seedPlan.test.ts — pure planning and arg parsing of `npm run vault:seed`.
import { describe, it, expect } from "vitest";
import { PLUGIN_DATA, parseSeedArgs, planSeed, seedSummary } from "./seedPlan";

const files = { "Hakobi/a.md": "a", "Hakobi/b.md": "b", [PLUGIN_DATA]: "{}" };

describe("parseSeedArgs", () => {
	it("defaults to no flags", () => {
		expect(parseSeedArgs([])).toEqual({ force: false, dryRun: false, help: false });
	});
	it("parses --force, --dry-run, --help and ignores a bare --", () => {
		expect(parseSeedArgs(["--", "--force", "--dry-run", "-h"])).toEqual({ force: true, dryRun: true, help: true });
	});
	it("rejects unknown options with the usage text", () => {
		expect(() => parseSeedArgs(["--nope"])).toThrow(/Unknown option --nope[\s\S]*Usage/);
	});
});

describe("planSeed", () => {
	it("writes what is missing", () => {
		expect(planSeed(files, new Set(), { force: false }).map((s) => s.action)).toEqual(["write", "write", "write"]);
	});
	it("keeps existing files without --force", () => {
		const plan = planSeed(files, new Set(["Hakobi/a.md"]), { force: false });
		expect(plan[0]).toEqual({ path: "Hakobi/a.md", action: "keep", reason: "exists" });
		expect(plan[1]?.action).toBe("write");
	});
	it("overwrites existing files with --force", () => {
		expect(planSeed(files, new Set(["Hakobi/a.md"]), { force: true })[0]?.action).toBe("overwrite");
	});
	it("never overwrites data.json, even with --force", () => {
		const plan = planSeed(files, new Set([PLUGIN_DATA]), { force: true });
		expect(plan[2]).toEqual({ path: PLUGIN_DATA, action: "keep", reason: "your rules" });
	});
});

describe("seedSummary", () => {
	it("counts actions, in dry-run wording when asked", () => {
		const plan = planSeed(files, new Set(["Hakobi/a.md"]), { force: false });
		expect(seedSummary(plan, false)).toBe("2 written, 0 overwritten, 1 kept");
		expect(seedSummary(plan, true)).toBe("dry run: 2 to write, 0 to overwrite, 1 kept");
	});
});
