// manifest.test.ts — pins the Obsidian version contract (SDD 003, ADR-9).
//
// WHY this file exists:
// Declarative settings rely on Obsidian 1.13.x APIs. The obsidian devDependency
// is an exact pin (tooling reproducibility, Constitution L1), the peer range
// and manifest minAppVersion must both require 1.13.1 so the release is never
// offered to hosts that lack the API. Reads files directly: the "obsidian"
// import resolves to the vitest mock, not the real package.

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const readJson = (file: string): Record<string, unknown> =>
	JSON.parse(readFileSync(path.join(root, file), "utf8")) as Record<string, unknown>;

describe("Obsidian version contract (ADR-9)", () => {
	it("manifest.minAppVersion is 1.13.1", () => {
		expect(readJson("manifest.json").minAppVersion).toBe("1.13.1");
	});

	it("devDependencies.obsidian is the exact pin 1.14.4", () => {
		const pkg = readJson("package.json") as { devDependencies: Record<string, string> };
		expect(pkg.devDependencies.obsidian).toBe("1.14.4");
	});

	it("peerDependencies.obsidian is >=1.13.1", () => {
		const pkg = readJson("package.json") as { peerDependencies: Record<string, string> };
		expect(pkg.peerDependencies.obsidian).toBe(">=1.13.1");
	});
});
