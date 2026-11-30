// session.ts — the throw-away files of `npm run live:open`: a temp root with
// the vault (`Hakobi/`, the dev-vault fixtures and sample rules), the sample
// import source / export target (`Hakobi-sources/`) and an isolated Obsidian
// profile (`profile/`). Pure planners plus a thin fs layer; nothing here
// touches the repo or the user's real Obsidian profile.
// Ported from obsidian-manabi's test/live/vault.ts.

import { randomBytes } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { devVaultFiles, VAULT } from "../devvault/devVaultFiles";
import { docsVaultFiles } from "./docsData";

export const PLUGIN_ID = "miyo-hakobi";

/**
 * Quoted JS string literal for an Obsidian plugin id, for building CDP
 * expressions. Only `[a-z0-9-]` is accepted, so nothing needs escaping.
 */
export function jsStringLiteral(id: string): string {
	if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Not a plugin id: ${JSON.stringify(id)}`);
	return `"${id}"`;
}

/** `PLUGIN_ID` as a JS literal, validated at module load. */
export const PLUGIN_ID_JS = jsStringLiteral(PLUGIN_ID);
export const PROFILE = "profile";
/** Name prefix of the temp root; the deletion guard refuses any other folder. */
export const ROOT_PREFIX = "hakobi-live-";
export const REQUIRED_PLUGIN_FILES = ["main.js", "manifest.json"] as const;
export const OPTIONAL_PLUGIN_FILES = ["styles.css"] as const;

/** Paths relative to the temp root, with `/` separators. */
export const PLUGIN_TARGET = `${VAULT}/.obsidian/plugins/${PLUGIN_ID}`;

/**
 * What the temp vault holds besides its config: nothing (`live:open --empty`),
 * the dev-vault fixtures with sample rules pointing into the temp root
 * (`live:open`), or the documentation vault (`docs:screenshots`).
 */
export type SessionContents = "empty" | "dev-vault" | "docs";

/**
 * Every file of the temp root but the plugin build, keyed by root-relative
 * path: the vault config (Hakobi enabled, empty app.json) plus `contents`.
 */
export function sessionFiles(root: string, contents: SessionContents): Record<string, string> {
	const extra = contents === "dev-vault" ? devVaultFiles(root) : contents === "docs" ? docsVaultFiles() : {};
	return {
		[`${VAULT}/.obsidian/community-plugins.json`]: JSON.stringify([PLUGIN_ID]),
		[`${VAULT}/.obsidian/app.json`]: "{}",
		...extra,
	};
}

export interface PluginCopy {
	from: string;
	to: string;
}

/**
 * The plugin build files to copy into the vault. Throws naming `npm run build`
 * when a required file is missing; a missing styles.css is skipped.
 */
export function pluginCopies(pluginDir: string, root: string, exists: (file: string) => boolean): PluginCopy[] {
	for (const name of REQUIRED_PLUGIN_FILES) {
		const file = path.join(pluginDir, name);
		if (!exists(file)) throw new Error(`Plugin build not found: ${file}. Run \`npm run build\` first (or set HAKOBI_PLUGIN_DIR).`);
	}
	return [...REQUIRED_PLUGIN_FILES, ...OPTIONAL_PLUGIN_FILES]
		.map((name) => ({ from: path.join(pluginDir, name), to: path.join(root, ...PLUGIN_TARGET.split("/"), name) }))
		.filter((copy) => exists(copy.from));
}

/** A vault id as Obsidian generates them (16 hex chars). */
export function newVaultId(): string {
	return randomBytes(8).toString("hex");
}

/**
 * The profile's vault registry: only the temp vault, open; app updates off,
 * so Obsidian opens that vault on start and never downloads an update.
 */
export function profileRegistry(vaultPath: string, vaultId: string, now: number): string {
	return JSON.stringify({ updateDisabled: true, vaults: { [vaultId]: { path: vaultPath, ts: now, open: true } } });
}

export interface TempSession {
	/** Real path of the temp root (holds vault, sample dirs, profile). */
	root: string;
	vault: string;
	profile: string;
}

/** Writes the temp root; on failure nothing is left behind. */
export async function createTempSession(options: { pluginDir: string; contents: SessionContents; tmpRoot?: string }): Promise<TempSession> {
	const root = await realpath(await mkdtemp(path.join(options.tmpRoot ?? tmpdir(), ROOT_PREFIX)));
	const at = (rel: string): string => path.join(root, ...rel.split("/"));
	try {
		const copies = pluginCopies(options.pluginDir, root, existsSync);
		for (const [rel, content] of Object.entries(sessionFiles(root, options.contents))) {
			await mkdir(path.dirname(at(rel)), { recursive: true });
			await writeFile(at(rel), content, "utf8");
		}
		await mkdir(at(PLUGIN_TARGET), { recursive: true });
		for (const copy of copies) await copyFile(copy.from, copy.to);
		const vault = at(VAULT);
		const profile = at(PROFILE);
		await mkdir(profile);
		await writeFile(path.join(profile, "obsidian.json"), profileRegistry(vault, newVaultId(), Date.now()), "utf8");
		return { root, vault, profile };
	} catch (error) {
		await rm(root, { recursive: true, force: true });
		throw error;
	}
}

/** What to delete afterwards: the profile always, the whole root unless `keep`. */
export function cleanupDirs(session: TempSession, keep: boolean): string[] {
	return keep ? [session.profile] : [session.root];
}

/**
 * Defence in depth before anything is deleted: the root must be a
 * `hakobi-live-*` folder directly under `tmpBase` (the real OS temp dir),
 * and `dir` must be that root or its profile. Throws otherwise.
 */
export function assertRemovable(dir: string, session: TempSession, tmpBase: string): void {
	const root = path.resolve(session.root);
	const target = path.resolve(dir);
	const rootOk = path.basename(root).startsWith(ROOT_PREFIX) && path.dirname(root) === path.resolve(tmpBase);
	const dirOk = target === root || target === path.join(root, PROFILE);
	if (!rootOk || !dirOk) throw new Error(`Refusing to delete ${target}: not a ${ROOT_PREFIX}* temp folder (or its ${PROFILE}/) directly under ${tmpBase}`);
}

/** {@link cleanupDirs}, each checked by {@link assertRemovable} against the real OS temp dir. */
export function removableDirs(session: TempSession, keep: boolean, tmpBase: string = realpathSync(tmpdir())): string[] {
	const dirs = cleanupDirs(session, keep);
	for (const dir of dirs) assertRemovable(dir, session, tmpBase);
	return dirs;
}
