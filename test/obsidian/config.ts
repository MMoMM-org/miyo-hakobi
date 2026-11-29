// config.ts — environment of `npm run live:open` (docs/live-testing.md).
// Pure: the env, an existence check and the repo root are passed in.
// Ported from obsidian-manabi's test/live/config.ts.

import path from "node:path";

export const DEFAULT_OBSIDIAN_BIN = "/Applications/Obsidian.app/Contents/MacOS/Obsidian";

export interface LiveConfig {
	/** Obsidian executable (`OBSIDIAN_BIN`). */
	bin: string;
	/** Whether `bin` exists on this machine (false in the Docker container, Linux, CI). */
	binFound: boolean;
	/** `HAKOBI_LIVE=0`: live:open refuses to start. */
	disabled: boolean;
	/** `OBSIDIAN_EXPECT_VERSION`: the launch fails when Obsidian reports another version. */
	expectVersion: string | null;
	/** Folder with the release build main.js, manifest.json, styles.css (`HAKOBI_PLUGIN_DIR`, default `build/`). */
	pluginDir: string;
}

type Env = Record<string, string | undefined>;

const nonEmpty = (value: string | undefined): string | null => (value === undefined || value === "" ? null : value);

export function resolveLiveConfig(env: Env, exists: (file: string) => boolean, repoRoot: string): LiveConfig {
	const bin = nonEmpty(env["OBSIDIAN_BIN"]) ?? DEFAULT_OBSIDIAN_BIN;
	return {
		bin,
		binFound: exists(bin),
		disabled: env["HAKOBI_LIVE"] === "0",
		expectVersion: nonEmpty(env["OBSIDIAN_EXPECT_VERSION"]),
		pluginDir: path.resolve(repoRoot, nonEmpty(env["HAKOBI_PLUGIN_DIR"]) ?? "build"),
	};
}

/** Null when live:open may start, else the message to fail with. */
export function configProblem(config: LiveConfig): string | null {
	if (config.disabled) return "live:open is disabled (HAKOBI_LIVE=0).";
	if (!config.binFound) return `Obsidian not found at ${config.bin}; run on the macOS host or set OBSIDIAN_BIN.`;
	return null;
}
