// devVaultFiles.ts — single source of truth for what `npm run vault:seed`
// puts into the dev vault test/Hakobi: fixture notes for the export rules, a
// sample import source dir, an export target dir, and sample rules.
// Keys are paths relative to the repo's `test/` directory.

import path from "node:path";
import { DEFAULT_GLOBAL_SETTINGS } from "../../src/persistence/RuleStore";
import { PLUGIN_DATA } from "./seedPlan";

export const VAULT = "Hakobi";
export const SOURCES = "Hakobi-sources";
/** Absolute-path rules need the same directory on every host; the repo is mounted at the same path in Docker and on macOS. */
export const IMPORT_DIR = `${SOURCES}/import`;
export const EXPORT_DIR = `${SOURCES}/export`;

/** Fixture notes (committed in test/Hakobi, kept byte-identical). */
export function fixtureNotes(): Record<string, string> {
	return {
		[`${VAULT}/200 Outbox/Outbox 1.md`]: "Outbox",
		[`${VAULT}/Export Note.md`]: "Export",
		[`${VAULT}/Tag Note.md`]: "#export\n\nThe Tag is all I need\n\n",
	};
}

/** Sample rules (schemaVersion 1) with absolute paths under `testRoot`. */
export function sampleData(testRoot: string): string {
	const importDir = path.join(testRoot, IMPORT_DIR);
	const exportDir = path.join(testRoot, EXPORT_DIR);
	const base = { everyMinutes: 10, action: "copy", onCollision: "skip", flattenOnTarget: false, dryRun: false };
	const data = {
		schemaVersion: 1,
		rules: [
			{ id: "6f0d1c2e-5a4b-4c3d-8e7f-0a1b2c3d4e01", name: "Sample import", ...base, direction: "import", sourcePath: importDir, destinationVaultPath: "100 Inbox" },
			{ id: "6f0d1c2e-5a4b-4c3d-8e7f-0a1b2c3d4e02", name: "Sample export folder", ...base, direction: "export", sourceType: "folder", sourceVaultPath: "200 Outbox", destinationPath: exportDir },
			{ id: "6f0d1c2e-5a4b-4c3d-8e7f-0a1b2c3d4e03", name: "Sample export tag", ...base, direction: "export", sourceType: "tag", tags: ["#export"], tagMatch: "any", destinationPath: exportDir },
			{ id: "6f0d1c2e-5a4b-4c3d-8e7f-0a1b2c3d4e04", name: "Sample export note", ...base, direction: "export", sourceType: "note", sourceVaultNotePath: "Export Note.md", destinationPath: exportDir },
		],
		globalSettings: { ...DEFAULT_GLOBAL_SETTINGS },
	};
	return `${JSON.stringify(data, null, "\t")}\n`;
}

/** Every file to seed, keyed by path relative to `testRoot` (the repo's test/ dir). */
export function devVaultFiles(testRoot: string): Record<string, string> {
	return {
		...fixtureNotes(),
		[`${IMPORT_DIR}/Voice memo transcript.txt`]: "Sample import file 1: a voice memo transcript.\n",
		[`${IMPORT_DIR}/Snippet.md`]: "# Snippet\n\nSample import file 2.\n",
		[`${IMPORT_DIR}/Meeting notes.txt`]: "Sample import file 3: meeting notes.\n",
		[`${EXPORT_DIR}/README.txt`]: "Export target of the sample export rules (npm run vault:seed).\n",
		[PLUGIN_DATA]: sampleData(testRoot),
	};
}
