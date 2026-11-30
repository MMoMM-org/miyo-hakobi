/**
 * `npm run docs:screenshots [-- --only <name>[,<name>…]]`: the user docs'
 * settings pictures (assets/hakobi_*.png) taken in a throw-away real
 * Obsidian on the docs vault (test/obsidian/docsData.ts), light theme,
 * 1200 px wide at 1x. macOS host only; run `npm run build` first.
 * A failed shot leaves its image untouched; exit code 1 when any failed.
 * Registry and snippets: test/obsidian/docShots.ts (docs/live-testing.md).
 */

import { rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { CdpClient, connectWebSocket, listTargets } from "../test/obsidian/cdp";
import { DOCS_RULES } from "../test/obsidian/docsData";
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
	unmarkSnippet,
	type DocShot,
	type RegionProbe,
} from "../test/obsidian/docShots";
import { REPO_ROOT, tryEvaluate, withObsidian } from "../test/obsidian/launch";
import { waitFor } from "../test/obsidian/wait";

const ASSETS = path.join(REPO_ROOT, "assets");
const WIDTH = 1200;
const BASE_HEIGHT = 900;
const MAX_HEIGHT = 2000;
const UI_TIMEOUT_MS = 10_000;
/** Settle time for page slide-ins, modal animations and re-layout after a resize. */
const SETTLE_MS = 600;

const say = (line: string): void => console.log(`[docs:screenshots] ${line}`);
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

async function until(cdp: CdpClient, snippet: string, what: string): Promise<void> {
	await waitFor(() => tryEvaluate<boolean>(cdp, snippet), { timeoutMs: UI_TIMEOUT_MS, what });
}

/** The first rule shown on a rules page, to know it has rendered. */
function firstRuleOn(page: string): string {
	const direction = page === "Import rules" ? "import" : "export";
	const rule = DOCS_RULES.find((r) => r.direction === direction);
	if (!rule) throw new Error(`No docs rule for ${page}`);
	return rule.name;
}

/** The CDP client of the window marked with `token` (a settings window of its own on newer builds). */
async function markedWindow(port: number, token: string): Promise<CdpClient> {
	for (const target of await listTargets(port)) {
		if (target.type !== "page" || !target.webSocketDebuggerUrl) continue;
		const client = await connectWebSocket(target.webSocketDebuggerUrl, 3_000)
			.then((t) => new CdpClient(t))
			.catch(() => null);
		if (!client) continue;
		if ((await tryEvaluate<boolean>(client, markedSnippet(token))) === true) return client;
		client.close();
	}
	throw new Error("The settings are shown in a window that no CDP target holds");
}

async function writeAtomic(target: string, data: Buffer): Promise<void> {
	const temp = path.join(path.dirname(target), `.${path.basename(target)}.tmp`);
	try {
		await writeFile(temp, data);
		await rename(temp, target);
	} catch (e) {
		await rm(temp, { force: true });
		throw e;
	}
}

async function scene(cdp: CdpClient, shot: DocShot): Promise<void> {
	await cdp.evaluate(closeAllSnippet());
	await pause(300);
	await cdp.evaluate(openSettingsSnippet());
	await until(cdp, rowShownSnippet("Import rules"), "Hakobi's settings tab");
	if (shot.page !== undefined) {
		if (!(await cdp.evaluate<boolean>(openPageSnippet(shot.page)))) throw new Error(`No "${shot.page}" entry in Hakobi's settings`);
		await until(cdp, rowShownSnippet(firstRuleOn(shot.page)), `the "${shot.page}" page`);
	}
	await pause(SETTLE_MS);
	if (shot.edit !== undefined) {
		if (!(await cdp.evaluate<boolean>(editRuleSnippet(shot.edit)))) throw new Error(`No Edit button for rule "${shot.edit}"`);
		await until(cdp, dialogShownSnippet(), `the editor of "${shot.edit}"`);
		await pause(SETTLE_MS);
	}
}

async function capture(cdp: CdpClient, port: number, shot: DocShot, index: number): Promise<number> {
	const token = `shot-${index}-${Date.now()}`;
	const probe = () => cdp.evaluate<RegionProbe>(probeRegionSnippet(shot.region, token));
	const first = await probe();
	if (!first.found) throw new Error(`Region "${shot.region}" not found`);
	const target = first.inMain ? cdp : await markedWindow(port, token);
	try {
		const resize = (height: number) => target.send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height, deviceScaleFactor: 1, mobile: false });
		await resize(BASE_HEIGHT);
		await pause(SETTLE_MS);
		const height = grownHeight(BASE_HEIGHT, (await probe()).overflow, MAX_HEIGHT);
		if (height !== BASE_HEIGHT) {
			await resize(height);
			await pause(SETTLE_MS);
		}
		const { rect } = await probe();
		await target.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
		await pause(200);
		const shotData = await target.send<{ data: string }>("Page.captureScreenshot", { format: "png", clip: { ...rect, scale: 1 } });
		const png = Buffer.from(shotData.data, "base64");
		await writeAtomic(path.join(ASSETS, `${shot.name}.png`), png);
		return png.length;
	} finally {
		await cdp.evaluate(unmarkSnippet()).catch(() => undefined);
		await target.send("Emulation.clearDeviceMetricsOverride").catch(() => undefined);
		if (target !== cdp) target.close();
	}
}

async function main(argv: readonly string[]): Promise<number> {
	const { only } = parseShotArgs(argv, DOC_SHOTS.map((s) => s.name));
	const shots = DOC_SHOTS.filter((s) => only === null || only.includes(s.name));
	return withObsidian({ contents: "docs", keep: false, logName: "hakobi-docs-shots" }, async ({ cdp, port, appVersion }) => {
		say(`Obsidian ${appVersion}, ${shots.length} shot(s) into ${path.relative(REPO_ROOT, ASSETS)}/`);
		await cdp.evaluate(lightThemeSnippet());
		await pause(SETTLE_MS);
		const failed: string[] = [];
		for (const [i, shot] of shots.entries()) {
			try {
				await scene(cdp, shot);
				const bytes = await capture(cdp, port, shot, i);
				say(`${shot.name}: taken (${Math.round(bytes / 1024)} KB)`);
			} catch (e) {
				failed.push(shot.name);
				say(`${shot.name}: FAILED — ${message(e)}`);
			}
		}
		await cdp.evaluate(closeAllSnippet()).catch(() => undefined);
		say(`taken ${shots.length - failed.length} · failed ${failed.length}${failed.length > 0 ? `: ${failed.join(", ")}` : ""}`);
		return failed.length > 0 ? 1 : 0;
	});
}

main(process.argv.slice(2)).then(
	(code) => {
		process.exitCode = code;
	},
	(error: unknown) => {
		console.error(message(error));
		process.exitCode = 1;
	},
);
