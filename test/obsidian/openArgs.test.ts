// @vitest-environment node
// openArgs.test.ts — option parsing and env config of `npm run live:open`.
import { describe, expect, it } from "vitest";
import { configProblem, DEFAULT_OBSIDIAN_BIN, resolveLiveConfig } from "./config";
import { parseOpenArgs } from "./openArgs";
import { versionProblem } from "./version";

describe("parseOpenArgs", () => {
	it("defaults to no flags", () => {
		expect(parseOpenArgs([])).toEqual({ empty: false, keep: false, help: false });
	});
	it("parses --empty, --keep, --help and ignores a bare --", () => {
		expect(parseOpenArgs(["--", "--empty", "--keep", "-h"])).toEqual({ empty: true, keep: true, help: true });
	});
	it("rejects unknown options (Manabi's --demo included) with the usage text", () => {
		expect(() => parseOpenArgs(["--demo"])).toThrow(/Unknown option --demo[\s\S]*Usage/);
	});
});

describe("resolveLiveConfig", () => {
	const none = (): boolean => false;
	const all = (): boolean => true;

	it("defaults to the macOS app binary and the repo's build/ folder", () => {
		const config = resolveLiveConfig({}, none, "/repo");
		expect(config).toEqual({ bin: DEFAULT_OBSIDIAN_BIN, binFound: false, disabled: false, expectVersion: null, pluginDir: "/repo/build" });
	});
	it("reads OBSIDIAN_BIN, OBSIDIAN_EXPECT_VERSION, HAKOBI_PLUGIN_DIR (relative to the repo) and HAKOBI_LIVE=0", () => {
		const config = resolveLiveConfig(
			{ OBSIDIAN_BIN: "/opt/obsidian", OBSIDIAN_EXPECT_VERSION: "1.9.0", HAKOBI_PLUGIN_DIR: "out", HAKOBI_LIVE: "0" },
			(file) => file === "/opt/obsidian",
			"/repo",
		);
		expect(config).toEqual({ bin: "/opt/obsidian", binFound: true, disabled: true, expectVersion: "1.9.0", pluginDir: "/repo/out" });
	});
	it("treats empty values as unset", () => {
		expect(resolveLiveConfig({ OBSIDIAN_BIN: "", HAKOBI_PLUGIN_DIR: "" }, all, "/repo")).toMatchObject({ bin: DEFAULT_OBSIDIAN_BIN, pluginDir: "/repo/build" });
	});
});

describe("configProblem", () => {
	it("allows a found binary", () => {
		expect(configProblem(resolveLiveConfig({}, () => true, "/repo"))).toBeNull();
	});
	it("names the binary and the fix when Obsidian is missing", () => {
		expect(configProblem(resolveLiveConfig({ OBSIDIAN_BIN: "/nope" }, () => false, "/repo"))).toBe(
			"Obsidian not found at /nope; run on the macOS host or set OBSIDIAN_BIN.",
		);
	});
	it("refuses with HAKOBI_LIVE=0 even when Obsidian exists", () => {
		expect(configProblem(resolveLiveConfig({ HAKOBI_LIVE: "0" }, () => true, "/repo"))).toMatch(/HAKOBI_LIVE=0/);
	});
});

describe("versionProblem", () => {
	it("accepts a version at or above minAppVersion", () => {
		expect(versionProblem({ appVersion: "1.6.6", minAppVersion: "1.6.6", expectVersion: null })).toBeNull();
		expect(versionProblem({ appVersion: "1.10.0", minAppVersion: "1.6.6", expectVersion: null })).toBeNull();
	});
	it("rejects an older app, an unexpected version and an unreadable one", () => {
		expect(versionProblem({ appVersion: "1.5.0", minAppVersion: "1.6.6", expectVersion: null })).toMatch(/below the plugin's minAppVersion/);
		expect(versionProblem({ appVersion: "1.9.0", minAppVersion: "1.6.6", expectVersion: "1.9.1" })).toMatch(/Expected Obsidian 1\.9\.1/);
		expect(versionProblem({ appVersion: "unknown", minAppVersion: "1.6.6", expectVersion: null })).toMatch(/Could not read/);
	});
});
