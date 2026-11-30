// openSession.ts — `npm run live:open` (scripts/live-open.ts): a throw-away
// real Obsidian for inspecting the plugin by hand (docs/live-testing.md).
// Launch, isolation and cleanup live in launch.ts.
// Ported from obsidian-manabi's test/live/{openSession,harness}.ts.

import path from "node:path";
import { withObsidian } from "./launch";
import { OPEN_USAGE, parseOpenArgs } from "./openArgs";

const say = (line: string): void => console.log(`[live:open] ${line}`);

export async function openForInspection(argv: readonly string[]): Promise<void> {
	const options = parseOpenArgs(argv);
	if (options.help) {
		console.log(OPEN_USAGE);
		return;
	}
	const vault = await withObsidian({ contents: options.empty ? "empty" : "dev-vault", keep: options.keep, logName: "hakobi-live-open" }, async (obsidian) => {
		obsidian.cdp.close();
		say(`Obsidian ${obsidian.appVersion} with ${options.empty ? "an empty vault" : "the dev-vault fixtures and sample rules"}`);
		say(`vault: ${obsidian.session.vault}${options.keep ? " (kept afterwards)" : " (removed afterwards)"}`);
		if (!options.empty) say(`sample import source / export target: ${path.join(obsidian.session.root, "Hakobi-sources")}`);
		say(`Obsidian log: ${obsidian.logFile}`);
		say("Ctrl-C to quit and clean up (or quit Obsidian).");
		await obsidian.exited;
		say("Obsidian quit; cleaning up.");
		return obsidian.session.vault;
	});
	if (options.keep) say(`vault kept: ${vault}`);
}
