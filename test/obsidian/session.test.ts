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
import { assertRemovable, cleanupDirs, createTempSession, jsStringLiteral, PLUGIN_ID_JS, PLUGIN_TARGET, pluginCopies, profileRegistry, removableDirs, sessionFiles } from "./session";

describe("sessionFiles", () => {
	it("enables only Hakobi and writes an empty app.json", () => {
		const files = sessionFiles("/t", "empty");
		expect(files).toEqual({ "Hakobi/.obsidian/community-plugins.json": '["miyo-hakobi"]', "Hakobi/.obsidian/app.json": "{}" });
	});
	it("seeds the dev-vault fixtures (same module as vault:seed) with rules pointing into the temp root", () => {
		const files = sessionFiles("/t", "dev-vault");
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
		const session = await createTempSession({ pluginDir, contents: "dev-vault", tmpRoot });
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
		const session = await createTempSession({ pluginDir, contents: "empty", tmpRoot });
		expect(readdirSync(session.root).sort()).toEqual(["Hakobi", "profile"]);
		expect(readdirSync(session.vault)).toEqual([".obsidian"]);
		expect(readdirSync(path.join(session.vault, ".obsidian/plugins/miyo-hakobi")).sort()).toEqual(["main.js", "manifest.json", "styles.css"]);
	});

	it("leaves nothing behind when the build is missing", async () => {
		rmSync(path.join(pluginDir, "main.js"));
		await expect(createTempSession({ pluginDir, contents: "dev-vault", tmpRoot })).rejects.toThrow(/npm run build/);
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
		const kill = vi.fn<ProcessLike["kill"]>();
		const proc: ProcessLike & { kill: typeof kill } = {
			pid: 7,
			on: (event, listener) => listeners.set(event, listener),
			off: (event) => listeners.delete(event),
			kill,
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

	it("on exit cleans up without re-raising anything", () => {
		const { proc, listeners } = fakeProcess();
		const removed: string[] = [];
		const kill = vi.fn();
		const emergency = createEmergencyCleanup(proc, (dir) => void removed.push(dir));
		emergency.register({ kill, dirs: ["/t"] });
		listeners.get("exit")?.(0);
		expect(kill).toHaveBeenCalledOnce();
		expect(removed).toEqual(["/t"]);
		expect(proc.kill).not.toHaveBeenCalled();
		expect(emergency.listenerCount()).toBe(0);
	});

	it("on SIGTERM cleans up and re-raises SIGTERM", () => {
		const { proc, listeners } = fakeProcess();
		const removed: string[] = [];
		const emergency = createEmergencyCleanup(proc, (dir) => void removed.push(dir));
		emergency.register({ kill: () => undefined, dirs: ["/t"] });
		listeners.get("SIGTERM")?.("SIGTERM");
		expect(removed).toEqual(["/t"]);
		expect(proc.kill).toHaveBeenCalledWith(7, "SIGTERM");
	});

	it("still removes every dir when kill or a removal throws", () => {
		const { proc, listeners } = fakeProcess();
		const removed: string[] = [];
		const emergency = createEmergencyCleanup(proc, (dir) => {
			if (dir === "/a") throw new Error("busy");
			removed.push(dir);
		});
		emergency.register({ kill: () => { throw new Error("gone"); }, dirs: ["/a", "/b"] });
		emergency.register({ kill: () => undefined, dirs: ["/c"] });
		listeners.get("SIGINT")?.("SIGINT");
		expect(removed).toEqual(["/b", "/c"]);
		expect(proc.kill).toHaveBeenCalledWith(7, "SIGINT");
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

describe("deletion guard", () => {
	const tmpBase = "/var/tmp-base";
	const root = `${tmpBase}/hakobi-live-abc123`;
	const session = { root, vault: `${root}/Hakobi`, profile: `${root}/profile` };

	it("accepts the temp root and its profile", () => {
		expect(() => assertRemovable(root, session, tmpBase)).not.toThrow();
		expect(() => assertRemovable(`${root}/profile`, session, tmpBase)).not.toThrow();
		expect(removableDirs(session, false, tmpBase)).toEqual([root]);
		expect(removableDirs(session, true, tmpBase)).toEqual([`${root}/profile`]);
	});

	it("rejects anything else inside or beside the root", () => {
		for (const dir of [`${root}/Hakobi`, `${root}/..`, `${tmpBase}/hakobi-live-other`, tmpBase, "/"]) {
			expect(() => assertRemovable(dir, session, tmpBase), dir).toThrow(/Refusing to delete/);
		}
	});

	it("rejects a root that is not a hakobi-live-* folder directly under the temp dir", () => {
		const repo = path.resolve(__dirname, "../..");
		const roots = [repo, "/", `${tmpBase}/other-abc`, `${tmpBase}/nested/hakobi-live-abc`, "/elsewhere/hakobi-live-abc"];
		for (const bad of roots) {
			const s = { root: bad, vault: path.join(bad, "Hakobi"), profile: path.join(bad, "profile") };
			expect(() => removableDirs(s, false, tmpBase), bad).toThrow(/Refusing to delete/);
			expect(() => removableDirs(s, true, tmpBase), bad).toThrow(/Refusing to delete/);
		}
	});

	it("accepts a real session created under the OS temp dir", async () => {
		const pluginDir = mkdtempSync(path.join(tmpdir(), "hakobi-guard-build-"));
		try {
			for (const n of ["main.js", "manifest.json"]) writeFileSync(path.join(pluginDir, n), "x");
			const real = await createTempSession({ pluginDir, contents: "empty" });
			try {
				expect(removableDirs(real, false)).toEqual([real.root]);
			} finally {
				rmSync(real.root, { recursive: true, force: true });
			}
		} finally {
			rmSync(pluginDir, { recursive: true, force: true });
		}
	});
});

describe("jsStringLiteral", () => {
	it("quotes a valid plugin id", () => {
		expect(jsStringLiteral("miyo-hakobi")).toBe('"miyo-hakobi"');
		expect(PLUGIN_ID_JS).toBe('"miyo-hakobi"');
	});
	it.each(['a"b', "a\\b", "</script>", "a\u2028b", "a b", "", "A"])("rejects %j", (id) => {
		expect(() => jsStringLiteral(id)).toThrow();
	});
});
