/**
 * Tests for the openEditor seam builder (spec 003, T3.2 follow-up): a saved
 * rule goes to afterEditorSave, and a failing modal never rejects.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { buildOpenEditor } from "../../src/settings/openEditor";
import type { Rule } from "../../src/domain/rule";

const RULE = { id: "r1", name: "R", direction: "export" } as unknown as Rule;

function setup(open: (direction: "import" | "export", rule?: Rule) => Promise<Rule | undefined>) {
	const afterEditorSave = vi.fn(async (_r: Rule | undefined) => {});
	const notices = { transient: vi.fn() };
	const openEditor = buildOpenEditor({ open: vi.fn(open), afterEditorSave, notices });
	return { openEditor, afterEditorSave, notices };
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("buildOpenEditor", () => {
	it("passes direction and rule to the modal and the saved rule to afterEditorSave", async () => {
		const open = vi.fn(async () => RULE);
		const afterEditorSave = vi.fn(async (_r: Rule | undefined) => {});
		const openEditor = buildOpenEditor({ open, afterEditorSave, notices: { transient: vi.fn() } });
		await openEditor("export", RULE);
		expect(open).toHaveBeenCalledWith("export", RULE);
		expect(afterEditorSave).toHaveBeenCalledWith(RULE);
	});

	it("passes undefined to afterEditorSave when the modal is dismissed", async () => {
		const { openEditor, afterEditorSave } = setup(async () => undefined);
		await openEditor("import");
		expect(afterEditorSave).toHaveBeenCalledWith(undefined);
	});

	it("reports a rejecting modal with a notice and does not reject", async () => {
		const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
		const { openEditor, afterEditorSave, notices } = setup(async () => {
			throw new Error("modal broke");
		});
		await expect(openEditor("import")).resolves.toBeUndefined();
		expect(notices.transient).toHaveBeenCalledWith("Couldn't open rule editor: modal broke");
		expect(afterEditorSave).not.toHaveBeenCalled();
		expect(err).toHaveBeenCalled();
	});
});
