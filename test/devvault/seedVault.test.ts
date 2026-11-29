// seedVault.test.ts — fs behaviour of `npm run vault:seed` against a temp dir,
// plus: the seeded data.json must load through the real RuleStore validation.
import { mkdirSync, mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { RuleStore } from "../../src/persistence/RuleStore";
import { devVaultFiles, EXPORT_DIR, IMPORT_DIR } from "./devVaultFiles";
import { PLUGIN_DATA } from "./seedPlan";
import { seedDevVault } from "./seedVault";

let root: string;
const lines: string[] = [];
const log = (l: string): void => void lines.push(l);
const at = (rel: string): string => path.join(root, ...rel.split("/"));

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), "hakobi-seed-"));
	mkdirSync(at("Hakobi/.obsidian"), { recursive: true });
	lines.length = 0;
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("seedDevVault", () => {
	it("writes fixtures, import sources, export dir and data.json", async () => {
		await seedDevVault([], root, log);
		expect(readFileSync(at("Hakobi/Export Note.md"), "utf8")).toBe("Export");
		expect(existsSync(at(`${IMPORT_DIR}/Snippet.md`))).toBe(true);
		expect(existsSync(at(`${EXPORT_DIR}/README.txt`))).toBe(true);
		expect(existsSync(at(PLUGIN_DATA))).toBe(true);
		expect(existsSync(at("Hakobi/.obsidian/plugins/miyo-hakobi/device.json"))).toBe(false);
	});

	it("keeps existing files, overwrites them with --force", async () => {
		await seedDevVault([], root, log);
		writeFileSync(at("Hakobi/Export Note.md"), "edited");
		await seedDevVault([], root, log);
		expect(readFileSync(at("Hakobi/Export Note.md"), "utf8")).toBe("edited");
		expect(lines).toContain("kept: Hakobi/Export Note.md (exists)");
		await seedDevVault(["--force"], root, log);
		expect(readFileSync(at("Hakobi/Export Note.md"), "utf8")).toBe("Export");
	});

	it("never overwrites an existing data.json, even with --force", async () => {
		mkdirSync(path.dirname(at(PLUGIN_DATA)), { recursive: true });
		writeFileSync(at(PLUGIN_DATA), "my rules");
		await seedDevVault(["--force"], root, log);
		expect(readFileSync(at(PLUGIN_DATA), "utf8")).toBe("my rules");
	});

	it("writes nothing on --dry-run", async () => {
		await seedDevVault(["--dry-run"], root, log);
		expect(existsSync(at("Hakobi/Export Note.md"))).toBe(false);
		expect(existsSync(at(PLUGIN_DATA))).toBe(false);
		expect(existsSync(at("Hakobi-sources"))).toBe(false);
		expect(lines.some((l) => l.startsWith("would write:"))).toBe(true);
	});

	it("errors clearly when the vault has no .obsidian folder", async () => {
		rmSync(at("Hakobi/.obsidian"), { recursive: true });
		await expect(seedDevVault([], root, log)).rejects.toThrow(/No dev vault at .*missing \.obsidian/);
		expect(existsSync(at("Hakobi-sources"))).toBe(false);
	});

	it("rejects unknown options before touching disk", async () => {
		await expect(seedDevVault(["--bogus"], root, log)).rejects.toThrow(/Unknown option/);
	});
});

describe("seeded data.json", () => {
	it("loads through RuleStore with all four rule kinds and no warnings", async () => {
		const raw: unknown = JSON.parse(devVaultFiles(root)[PLUGIN_DATA] as string);
		const store = new RuleStore({ loadData: () => Promise.resolve(raw), saveData: () => Promise.resolve() });
		const { rules, warnings } = await store.load();
		expect(warnings).toEqual([]);
		expect(rules.map((r) => (r.direction === "import" ? "import" : r.sourceType))).toEqual(["import", "folder", "tag", "note"]);
		const import0 = rules[0];
		expect(import0?.direction === "import" && import0.sourcePath).toBe(path.join(root, IMPORT_DIR));
	});
});
