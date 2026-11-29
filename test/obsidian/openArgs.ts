// openArgs.ts — options of `npm run live:open` (docs/live-testing.md).
// Ported from obsidian-manabi's test/live/openArgs.ts without --demo.

export interface OpenOptions {
	/** `--empty`: an empty vault, no fixture notes and no sample rules. */
	empty: boolean;
	/** `--keep`: leave the temp vault and sample dirs on disk afterwards (the profile is always removed). */
	keep: boolean;
	help: boolean;
}

export const OPEN_USAGE = `Usage: npm run live:open -- [--empty] [--keep]
  Opens a throw-away Obsidian (temp profile) with the built plugin from build/
  on a temp copy of the dev-vault fixtures and sample rules.
  --empty  an empty vault instead (no fixture notes, no rules)
  --keep   keep the temp vault afterwards and print its path
Run npm run build first. Ctrl-C or quitting Obsidian ends it and cleans up.`;

export function parseOpenArgs(argv: readonly string[]): OpenOptions {
	const options: OpenOptions = { empty: false, keep: false, help: false };
	for (const arg of argv) {
		if (arg === "--") continue;
		else if (arg === "--empty") options.empty = true;
		else if (arg === "--keep") options.keep = true;
		else if (arg === "--help" || arg === "-h") options.help = true;
		else throw new Error(`Unknown option ${arg}\n${OPEN_USAGE}`);
	}
	return options;
}
