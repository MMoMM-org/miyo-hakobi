// openSession.ts — `npm run live:open` (scripts/live-open.ts): a throw-away
// real Obsidian for inspecting the plugin by hand (docs/live-testing.md).
//
// Isolation: Obsidian is spawned directly with a temp `--user-data-dir`
// whose obsidian.json registers only the temp vault, so the user's real
// profile, vault list and vaults are never read or written, and a running
// Obsidian is unaffected (the single-instance lock is per profile). Never
// `open -a` or obsidian:// URLs: those reach the user's own Obsidian.
//
// Thin by design: the pure parts (args, config, file plan, profile,
// cleanup) live in their own unit-tested modules.
// Ported from obsidian-manabi's test/live/{openSession,harness}.ts.

import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, existsSync, rmSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CdpClient, connectWebSocket, listTargets, pickWorkspaceTarget, showsVaultChooser, type CdpTarget } from "./cdp";
import { configProblem, resolveLiveConfig } from "./config";
import { createEmergencyCleanup } from "./emergency";
import { OPEN_USAGE, parseOpenArgs } from "./openArgs";
import { createTempSession, PLUGIN_ID, removableDirs } from "./session";
import { versionProblem } from "./version";
import { waitFor } from "./wait";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Generous: a cold Electron start on a busy Mac can take a while. */
const TIMEOUTS = { window: 45_000, layout: 45_000, plugin: 30_000, quit: 10_000 };

const LAYOUT_READY = `typeof app !== "undefined" && app.workspace?.layoutReady === true`;
const PLUGINS_ON = `(${LAYOUT_READY}) && app.plugins.isEnabled() === true`;
const PLUGIN_LOADED = `(${PLUGINS_ON}) && app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}] !== undefined`;

const say = (line: string): void => console.log(`[live:open] ${line}`);

export async function openForInspection(argv: readonly string[]): Promise<void> {
	const options = parseOpenArgs(argv);
	if (options.help) {
		console.log(OPEN_USAGE);
		return;
	}
	const config = resolveLiveConfig(process.env, existsSync, REPO_ROOT);
	const problem = configProblem(config);
	if (problem !== null) throw new Error(problem);
	const minAppVersion = await readMinAppVersion(config.pluginDir);

	const session = await createTempSession({ pluginDir: config.pluginDir, empty: options.empty });
	const logFile = path.join(tmpdir(), `hakobi-live-open-${new Date().toISOString().replace(/[:.]/g, "-")}.log`);
	const log = createWriteStream(logFile);
	let child: ChildProcess | null = null;
	let cdp: CdpClient | null = null;
	const dirs = removableDirs(session, options.keep);
	const emergency = createEmergencyCleanup(process, (dir) => rmSync(dir, { recursive: true, force: true }));
	const unregister = emergency.register({
		kill: () => {
			if (child && !hasExited(child)) child.kill("SIGKILL");
		},
		dirs,
	});
	const close = async (): Promise<void> => {
		try {
			cdp?.close();
			if (child) await stopProcess(child);
			log.end();
			for (const dir of dirs) await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
		} finally {
			unregister();
		}
	};

	try {
		const port = await freePort();
		const started = spawn(config.bin, [`--user-data-dir=${session.profile}`, `--remote-debugging-port=${port}`], {
			stdio: ["ignore", "pipe", "pipe"],
		});
		child = started;
		const exited = new Promise<void>((resolve) => started.once("exit", () => resolve()));
		started.stdout.pipe(log, { end: false });
		started.stderr.pipe(log, { end: false });
		const spawnError = new Promise<never>((_, reject) => started.once("error", (e) => reject(new Error(`Cannot start ${config.bin}: ${e.message}`))));
		spawnError.catch(() => undefined); // only the race below reports it

		const target = await Promise.race([findWindow(port, started), spawnError]);
		cdp = new CdpClient(await connectWebSocket(target.webSocketDebuggerUrl ?? ""));
		const client = cdp;
		await waitFor(() => tryEvaluate<boolean>(client, LAYOUT_READY), { timeoutMs: TIMEOUTS.layout, what: "workspace layout ready" });

		const opened = await client.evaluate<string>("app.vault.adapter.basePath");
		if (path.resolve(opened) !== session.vault) throw new Error(`Obsidian opened ${opened}, not the temp vault ${session.vault}`);

		const userAgent = await client.evaluate<string>("navigator.userAgent");
		const appVersion = /obsidian\/([\d.]+)/i.exec(userAgent)?.[1] ?? "unknown";
		const versionIssue = versionProblem({ appVersion, minAppVersion, expectVersion: config.expectVersion });
		if (versionIssue !== null) throw new Error(`${versionIssue} (binary: ${config.bin})`);

		await enableCommunityPlugins(client);
		await waitFor(() => tryEvaluate<boolean>(client, PLUGIN_LOADED), {
			timeoutMs: TIMEOUTS.plugin,
			what: `plugin "${PLUGIN_ID}" to load (check the build in ${config.pluginDir} and the console of the Obsidian window)`,
		});
		cdp.close();
		cdp = null;

		say(`Obsidian ${appVersion} with ${options.empty ? "an empty vault" : "the dev-vault fixtures and sample rules"}`);
		say(`vault: ${session.vault}${options.keep ? " (kept afterwards)" : " (removed afterwards)"}`);
		if (!options.empty) say(`sample import source / export target: ${path.join(session.root, "Hakobi-sources")}`);
		say(`Obsidian log: ${logFile}`);
		say("Ctrl-C to quit and clean up (or quit Obsidian).");
		await exited;
		say("Obsidian quit; cleaning up.");
		await close();
		if (options.keep) say(`vault kept: ${session.vault}`);
	} catch (error) {
		await close().catch((cleanupError: unknown) => console.warn("[live:open] cleanup after a failed launch failed:", cleanupError));
		if (error instanceof Error) error.message += `\nObsidian log: ${logFile}`;
		throw error;
	}
}

/** minAppVersion of the plugin build; also fails early with the build hint when build/ is empty. */
async function readMinAppVersion(pluginDir: string): Promise<string> {
	const main = path.join(pluginDir, "main.js");
	if (!existsSync(main)) throw new Error(`Plugin build not found: ${main}. Run \`npm run build\` first (or set HAKOBI_PLUGIN_DIR).`);
	const file = path.join(pluginDir, "manifest.json");
	const manifest = JSON.parse(await readFile(file, "utf8").catch(() => "{}")) as { minAppVersion?: unknown };
	if (typeof manifest.minAppVersion !== "string") throw new Error(`No minAppVersion in ${file}. Run \`npm run build\` first.`);
	return manifest.minAppVersion;
}

/**
 * Turns community plugins on for the temp vault. A fresh profile starts in
 * restricted mode (and may show the trust prompt): set Obsidian's per-vault
 * flag and reload, so the vault starts like a trusted one. If the flag name
 * differs in this version, fall back to the plugin API.
 */
async function enableCommunityPlugins(cdp: CdpClient): Promise<void> {
	if (await tryEvaluate<boolean>(cdp, PLUGINS_ON)) return;
	await cdp.evaluate(`localStorage.setItem("enable-plugin-" + app.appId, "true"); setTimeout(() => location.reload(), 50); true`);
	const enabled = await waitFor(() => tryEvaluate<boolean>(cdp, PLUGINS_ON), {
		timeoutMs: TIMEOUTS.layout,
		what: "the workspace to come back with community plugins on after the reload",
	}).catch(() => false);
	if (enabled) return;
	await waitFor(() => tryEvaluate<boolean>(cdp, LAYOUT_READY), { timeoutMs: TIMEOUTS.layout, what: "workspace layout ready" });
	await cdp.evaluate(`app.plugins.setEnable(true).then(() => app.plugins.enablePlugin(${JSON.stringify(PLUGIN_ID)}))`);
}

/** `evaluate` that answers null while the page reloads or has no `app` yet. */
async function tryEvaluate<T>(cdp: CdpClient, expression: string): Promise<T | null> {
	try {
		return await cdp.evaluate<T>(expression, 5_000);
	} catch {
		return null;
	}
}

async function findWindow(port: number, child: ChildProcess): Promise<CdpTarget> {
	let lastTargets: CdpTarget[] = [];
	return waitFor(
		async () => {
			if (hasExited(child)) throw new Error(`Obsidian exited during start (code ${String(child.exitCode)}, signal ${String(child.signalCode)})`);
			lastTargets = await listTargets(port).catch(() => []);
			return pickWorkspaceTarget(lastTargets);
		},
		{ timeoutMs: TIMEOUTS.window, what: "the vault window's CDP target" },
	).catch((error: unknown) => {
		const chooser = showsVaultChooser(lastTargets) ? " Obsidian shows its vault chooser: the temp profile's vault registry was not used." : "";
		throw new Error(`${error instanceof Error ? error.message : String(error)}.${chooser}\nTargets: ${JSON.stringify(lastTargets)}`);
	});
}

function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			const port = typeof address === "object" && address !== null ? address.port : 0;
			server.close(() => (port > 0 ? resolve(port) : reject(new Error("No free port"))));
		});
	});
}

function hasExited(child: ChildProcess): boolean {
	return child.exitCode !== null || child.signalCode !== null;
}

function waitForExit(child: ChildProcess, timeoutMs: number): Promise<boolean> {
	if (hasExited(child)) return Promise.resolve(true);
	return new Promise((resolve) => {
		const timer = setTimeout(() => resolve(false), timeoutMs);
		child.once("exit", () => {
			clearTimeout(timer);
			resolve(true);
		});
	});
}

async function stopProcess(child: ChildProcess): Promise<void> {
	if (hasExited(child)) return;
	child.kill("SIGTERM");
	if (await waitForExit(child, TIMEOUTS.quit)) return;
	child.kill("SIGKILL");
	await waitForExit(child, 5_000);
}
