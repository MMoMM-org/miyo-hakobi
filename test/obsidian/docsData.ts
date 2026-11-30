// docsData.ts — the vault of `npm run docs:screenshots`: realistic rules and
// notes for the user docs' pictures. External paths are placeholders under
// /Users/you, so no picture shows the machine (or temp dir) it was taken on.
// The rules never touch those paths during a shot: the screenshots are taken
// within seconds, and a failing scheduled run only reaches the audit log and
// the status bar, which the shots leave out.

import { DEFAULT_GLOBAL_SETTINGS } from "../../src/persistence/RuleStore";
import { VAULT } from "../devvault/devVaultFiles";

const PLUGIN_DIR = `${VAULT}/.obsidian/plugins/miyo-hakobi`;
export const DOCS_DATA = `${PLUGIN_DIR}/data.json`;
export const DOCS_DEVICE = `${PLUGIN_DIR}/device.json`;

interface Common {
	id: string;
	name: string;
	everyMinutes: number;
	action: "copy" | "move";
	onCollision: "skip" | "suffix";
	flattenOnTarget: boolean;
	dryRun: boolean;
}
type DocsImport = Common & { direction: "import"; sourcePath: string; destinationVaultPath: string };
type DocsExport = Common & { direction: "export"; destinationPath: string } & (
		| { sourceType: "folder"; sourceVaultPath: string }
		| { sourceType: "tag"; tags: string[]; tagMatch: "any" | "all" }
		| { sourceType: "note"; sourceVaultNotePath: string }
	);
export type DocsRule = DocsImport | DocsExport;

const id = (n: number): string => `d0c5d0c5-0000-4000-8000-${n.toString().padStart(12, "0")}`;

/** The rules the docs show; "Scanned receipts" stays off on this device. */
export const DOCS_RULES: readonly DocsRule[] = [
	{ id: id(1), name: "Voice memos", direction: "import", sourcePath: "/Users/you/Voice Memos/Transcripts", destinationVaultPath: "Inbox/Voice", everyMinutes: 15, action: "move", onCollision: "suffix", flattenOnTarget: true, dryRun: false },
	{ id: id(2), name: "Scanned receipts", direction: "import", sourcePath: "/Users/you/Documents/Scans", destinationVaultPath: "Inbox/Receipts", everyMinutes: 60, action: "copy", onCollision: "skip", flattenOnTarget: false, dryRun: false },
	{ id: id(3), name: "Journal backup", direction: "export", sourceType: "folder", sourceVaultPath: "Journal", destinationPath: "/Users/you/Backups/Journal", everyMinutes: 60, action: "copy", onCollision: "suffix", flattenOnTarget: false, dryRun: false },
	{ id: id(4), name: "Publish blog drafts", direction: "export", sourceType: "tag", tags: ["#publish"], tagMatch: "any", destinationPath: "/Users/you/Sites/blog/content", everyMinutes: 30, action: "copy", onCollision: "skip", flattenOnTarget: true, dryRun: false },
	{ id: id(5), name: "Reading list", direction: "export", sourceType: "note", sourceVaultNotePath: "Reading list.md", destinationPath: "/Users/you/Dropbox/Shared", everyMinutes: 120, action: "copy", onCollision: "skip", flattenOnTarget: false, dryRun: false },
];

const OFF_HERE = new Set([id(2)]);

/** Every file of the docs vault, keyed by path relative to the temp root. */
export function docsVaultFiles(): Record<string, string> {
	const enablement = Object.fromEntries(DOCS_RULES.map((r) => [r.id, !OFF_HERE.has(r.id)]));
	return {
		[`${VAULT}/.obsidian/appearance.json`]: JSON.stringify({ theme: "moonstone" }),
		[`${VAULT}/Journal/2026-11-30.md`]: "# Sunday\n\nQuiet day.\n",
		[`${VAULT}/Blog/Ferry notes.md`]: "#publish\n\n# Ferry notes\n",
		[`${VAULT}/Reading list.md`]: "# Reading list\n\n- The Overstory\n",
		[DOCS_DATA]: `${JSON.stringify({ schemaVersion: 1, rules: DOCS_RULES, globalSettings: { ...DEFAULT_GLOBAL_SETTINGS } }, null, "\t")}\n`,
		[DOCS_DEVICE]: `${JSON.stringify({ schemaVersion: 1, deviceId: id(99), ruleEnablement: enablement }, null, "\t")}\n`,
	};
}
