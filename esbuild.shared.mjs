/**
 * Build helpers shared by esbuild.config.mjs and unit tests
 * (test/build/stampDevManifest.test.ts). Kept free of side effects so tests
 * can import it without triggering a build.
 */

/**
 * The manifest deployed into the dev vault (test/Hakobi): the source manifest
 * with only the version stamped (`<version>-dev.<YYYYMMDD-HHMM>`, UTC), so
 * Obsidian's plugin loader sees every build as a fresh version and does not
 * serve a stale module. The input is never mutated; the canonical version
 * stays the GitHub release version.
 *
 * The `-dev.` suffix is a semver pre-release identifier, so it sorts BELOW
 * the canonical version.
 *
 * @param {Record<string, unknown> & { version: string }} manifest
 * @param {Date} [date]
 */
export function stampDevManifest(manifest, date = new Date()) {
	const stamp = date
		.toISOString()
		.slice(0, 16)
		.replace(/[-:]/g, "")
		.replace("T", "-");
	return { ...manifest, version: `${manifest.version}-dev.${stamp}` };
}
