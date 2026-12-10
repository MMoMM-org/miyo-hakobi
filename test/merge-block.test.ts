// Merge-block check (spec 006 T6.3, miyo-kouzou): this test fails on purpose,
// so the required check "CI" is red and the default-branch guard must refuse
// the merge. The pull request is closed unmerged afterwards.
import { describe, expect, it } from "vitest";

describe("merge-block check", () => {
	it("fails on purpose", () => {
		expect(1).toBe(2);
	});
});
