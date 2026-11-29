/**
 * `npm run vault:seed`: fixture notes, sample import source / export target
 * and sample rules into the dev vault test/Hakobi. Run through vite-node.
 */

import { seedDevVault } from "../test/devvault/seedVault";

seedDevVault(process.argv.slice(2)).catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
