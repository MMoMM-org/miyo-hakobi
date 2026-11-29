// @vitest-environment node
// session.test.ts — temp-vault file plan, profile registry, fs layer and
// cleanup of `npm run live:open` (no Obsidian involved).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RuleStore } from "../../src/persistence/RuleStore";
import { devVaultFiles } from "../devvault/devVaultFiles";
import { PLUGIN_DATA } from "../devvault/seedPlan";
import { createEmergencyCleanup, type ProcessLike } from "./emergency";
import { cleanupDirs, createTempSession, PLUGIN_TARGET, pluginCopies, profileRegistry, sessionFiles } from "./session";

describe("sessionFiles", () => {
	it("enables only Hakobi and writes an empty app.json", () => {
		const files = sessionFiles("/t", { empty: true });
		expect(files).toEqual({ "Hakobi/.obsidian/community-plugins.json": '["miyo-hakobi"]', "Hakobi/.obsidian/app.json": "{}" });
	});
	it("seeds the dev-vault fixtures (same module as vault:seed) with rules pointing into the temp root", () => {
		const files = sessionFiles("/t", { empty: false });
		expect(files).toMatchObject(devVaultFiles("/t"));
		const data = JSON.parse(files[PLUGIN_DATA] ?? "{}") as { rules: { sourcePath?: string; destinationPath?: string }[] };
		const paths = data.rules.map((r) => r.sourcePath ?? r.destinationPath ?? "");
		expect(paths).toEqual(["/t/Hakobi-sources/import", "/t/Hakobi-sources/export", "/t/Hakobi-sources/export", "/t/Hakobi-sources/export"]);
	});
	it("puts the sample data.json into the plugin folder the build is copied to", () => {
		expect(PLUGIN_DATA).toBe(`${PLUGIN_TARGET}/data.json`);
	});
});

describe("pluginCopies", () => {
	it("copies main.js, manifest.json and styles.css into the vault's plugin folder", () => {
		expect(pluginCopies("/b", "/t", () => true)).toEqual(
			["main.js", "manifest.json", "styles.css"].map((n) => ({ from: `/b/${n}`, to: `/t/Hakobi/.obsidian/plugins/miyo-hakobi/${n}` })),
		);
	});
	it("skips a missing styles.css", () => {
		expect(pluginCopies("/b", "/t", (f) => !f.endsWith("styles.css")).map((c) => path.basename(c.from))).toEqual(["main.js", "manifest.json"]);
	});
	it("fails with the build hint when main.js is missing", () => {
		expect(() => pluginCopies("/b", "/t", (f) => !f.endsWith("main.js"))).toThrow(/\/b\/main\.js\. Run `npm run build` first/);
	});
});

describe("profileRegistry", () => {
	it("registers only the temp vault, open, with app updates off", () => {
		expect(JSON.parse(profileRegistry("/t/Hakobi", "abcd", 42))).toEqual({
			updateDisabled: true,
			vaults: { abcd: { path: "/t/Hakobi", ts: 42, open: true } },
		});
	});
});

describe("createTempSession", () => {
	let tmpRoot: string;
	let pluginDir: string;

	beforeEach(() => {
		tmpRoot = mkdtempSync(path.join(tmpdir(), "hakobi-live-test-"));
		pluginDir = path.join(tmpRoot, "build");
		mkdirSync(pluginDir);
		for (const n of ["main.js", "manifest.json", "styles.css"]) writeFileSync(path.join(pluginDir, n), `/* ${n} */`);
	});
	afterEach(() => rmSync(tmpRoot, { recursive: true, force: true }));

	it("writes vault, plugin build, sample dirs and an isolated profile", async () => {
		const session = await createTempSession({ pluginDir, empty: false, tmpRoot });
		expect(session.vault).toBe(path.join(session.root, "Hakobi"));
		expect(readFileSync(path.join(session.vault, ".obsidian/plugins/miyo-hakobi/main.js"), "utf8")).toBe("/* main.js */");
		expect(existsSync(path.join(session.root, "Hakobi-sources/import/Snippet.md"))).toBe(true);
		const registry = JSON.parse(readFileSync(path.join(session.profile, "obsidian.json"), "utf8")) as { vaults: Record<string, { path: string }> };
		expect(Object.values(registry.vaults).map((v) => v.path)).toEqual([session.vault]);
		const data = JSON.parse(readFileSync(path.join(session.vault, ".obsidian/plugins/miyo-hakobi/data.json"), "utf8")) as unknown;
		const store = new RuleStore({ loadData: () => Promise.resolve(data), saveData: () => Promise.resolve() });
		const { rules, warnings } = await store.load();
		expect(warnings).toEqual([]);
		expect(rules).toHaveLength(4);
	});

	it("writes no fixtures with --empty", async () => {
		const session = await createTempSession({ pluginDir, empty: true, tmpRoot });
		expect(readdirSync(session.root).sort()).toEqual(["Hakobi", "profile"]);
		expect(readdirSync(session.vault)).toEqual([".obsidian"]);
		expect(readdirSync(path.join(session.vault, ".obsidian/plugins/miyo-hakobi")).sort()).toEqual(["main.js", "manifest.json", "styles.css"]);
	});

	it("leaves nothing behind when the build is missing", async () => {
		rmSync(path.join(pluginDir, "main.js"));
		await expect(createTempSession({ pluginDir, empty: false, tmpRoot })).rejects.toThrow(/npm run build/);
		expect(readdirSync(tmpRoot)).toEqual(["build"]);
	});
});

describe("cleanup", () => {
	const session = { root: "/t", vault: "/t/Hakobi", profile: "/t/profile" };

	it("removes the whole temp root, or only the profile with --keep", () => {
		expect(cleanupDirs(session, false)).toEqual(["/t"]);
		expect(cleanupDirs(session, true)).toEqual(["/t/profile"]);
	});

	function fakeProcess() {
		const listeners = new Map<string, (...args: unknown[]) => void>();
		const proc: ProcessLike & { kill: ReturnType<typeof vi.fn> } = {
			pid: 7,
			on: (event, listener) => listeners.set(event, listener),
			off: (event) => listeners.delete(event),
			kill: vi.fn(),
		};
		return { proc, listeners };
	}

	it("on Ctrl-C kills Obsidian, removes the session's dirs and re-raises the signal", () => {
		const { proc, listeners } = fakeProcess();
		const removed: string[] = [];
		const emergency = createEmergencyCleanup(proc, (dir) => void removed.push(dir));
		const kill = vi.fn();
		emergency.register({ kill, dirs: cleanupDirs(session, true) });
		listeners.get("SIGINT")?.("SIGINT");
		expect(kill).toHaveBeenCalledOnce();
		expect(removed).toEqual(["/t/profile"]);
		expect(proc.kill).toHaveBeenCalledWith(7, "SIGINT");
		expect(emergency.listenerCount()).toBe(0);
	});

	it("installs no handlers once the session unregistered", () => {
		const { proc, listeners } = fakeProcess();
		const emergency = createEmergencyCleanup(proc, () => undefined);
		const unregister = emergency.register({ kill: () => undefined, dirs: ["/t"] });
		expect(emergency.listenerCount()).toBe(3);
		unregister();
		expect(emergency.listenerCount()).toBe(0);
		expect(listeners.size).toBe(0);
	});
});
