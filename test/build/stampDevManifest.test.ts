// stampDevManifest.test.ts — the dev-vault manifest stamp (esbuild.shared.mjs).
import { describe, it, expect } from "vitest";
// @ts-expect-error plain .mjs build helper without type declarations
import { stampDevManifest } from "../../esbuild.shared.mjs";

type Manifest = { id: string; version: string; isDesktopOnly: boolean };

describe("stampDevManifest", () => {
	const manifest: Manifest = { id: "miyo-hakobi", version: "0.3.0", isDesktopOnly: true };

	it("appends -dev.<YYYYMMDD-HHMM> (UTC) to the version", () => {
		const out = stampDevManifest(manifest, new Date("2026-04-28T16:20:59Z")) as Manifest;
		expect(out.version).toBe("0.3.0-dev.20260428-1620");
	});

	it("keeps every other manifest field and does not mutate the input", () => {
		const out = stampDevManifest(manifest, new Date("2026-04-28T16:20:00Z")) as Manifest;
		expect(out.id).toBe("miyo-hakobi");
		expect(out.isDesktopOnly).toBe(true);
		expect(manifest.version).toBe("0.3.0");
	});

	it("produces a different version for a different minute", () => {
		const a = stampDevManifest(manifest, new Date("2026-04-28T16:20:00Z")) as Manifest;
		const b = stampDevManifest(manifest, new Date("2026-04-28T16:21:00Z")) as Manifest;
		expect(a.version).not.toBe(b.version);
	});
});
