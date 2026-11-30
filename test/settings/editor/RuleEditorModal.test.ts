/**
 * Tests for RuleEditorModal — the modal shell that hosts the inline rule
 * editors now that declarative settings have no inline editor slot.
 */

import { describe, it, expect, vi } from "vitest";
import { App } from "obsidian";
import { RuleEditorModal } from "../../../src/settings/editor/RuleEditorModal";
import type { Rule, ImportRule, ExportRule } from "../../../src/types/index";

type DoneCb = (r: Rule | undefined) => void;

interface FakeEditor {
	renderForCreate: ReturnType<typeof vi.fn>;
	renderForEdit: ReturnType<typeof vi.fn>;
	done: DoneCb | undefined;
}

function makeEditor(): FakeEditor {
	const fake: FakeEditor = {
		done: undefined,
		renderForCreate: vi.fn((_el: HTMLElement, onDone: DoneCb) => {
			fake.done = onDone;
		}),
		renderForEdit: vi.fn((_el: HTMLElement, _rule: Rule, onDone: DoneCb) => {
			fake.done = onDone;
		}),
	};
	return fake;
}

const IMPORT_RULE = { id: "i1", direction: "import", name: "I" } as unknown as ImportRule;
const EXPORT_RULE = { id: "e1", direction: "export", name: "E" } as unknown as ExportRule;

function setup() {
	const importEditor = makeEditor();
	const exportEditor = makeEditor();
	const editors = { importEditor, exportEditor };
	return { importEditor, exportEditor, editors, app: new App() };
}

describe("RuleEditorModal", () => {
	it("create import: renders the import editor into contentEl with title", () => {
		const { app, editors, importEditor, exportEditor } = setup();
		const modal = new RuleEditorModal(app, "import", editors);
		void modal.show();
		expect(importEditor.renderForCreate).toHaveBeenCalledWith(modal.contentEl, expect.any(Function));
		expect(exportEditor.renderForCreate).not.toHaveBeenCalled();
		expect(modal.titleEl.textContent).toBe("New import rule");
	});

	it("create export: renders the export editor with title", () => {
		const { app, editors, exportEditor } = setup();
		const modal = new RuleEditorModal(app, "export", editors);
		void modal.show();
		expect(exportEditor.renderForCreate).toHaveBeenCalledWith(modal.contentEl, expect.any(Function));
		expect(modal.titleEl.textContent).toBe("New export rule");
	});

	it("edit import / export: renders renderForEdit with title", () => {
		const a = setup();
		const m1 = new RuleEditorModal(a.app, "import", a.editors, IMPORT_RULE);
		void m1.show();
		expect(a.importEditor.renderForEdit).toHaveBeenCalledWith(m1.contentEl, IMPORT_RULE, expect.any(Function));
		expect(m1.titleEl.textContent).toBe("Edit import rule");

		const b = setup();
		const m2 = new RuleEditorModal(b.app, "export", b.editors, EXPORT_RULE);
		void m2.show();
		expect(b.exportEditor.renderForEdit).toHaveBeenCalledWith(m2.contentEl, EXPORT_RULE, expect.any(Function));
		expect(m2.titleEl.textContent).toBe("Edit export rule");
	});

	it("Save resolves with the rule and closes; later close does not re-resolve", async () => {
		const { app, editors, importEditor } = setup();
		const modal = new RuleEditorModal(app, "import", editors);
		const p = modal.show();
		importEditor.done!(IMPORT_RULE);
		await expect(p).resolves.toBe(IMPORT_RULE);
		expect(modal.close).toHaveBeenCalledTimes(1);
		modal.onClose();
		await expect(p).resolves.toBe(IMPORT_RULE);
	});

	it("Cancel resolves undefined and closes", async () => {
		const { app, editors, exportEditor } = setup();
		const modal = new RuleEditorModal(app, "export", editors);
		const p = modal.show();
		exportEditor.done!(undefined);
		await expect(p).resolves.toBeUndefined();
		expect(modal.close).toHaveBeenCalledTimes(1);
	});

	it("Escape / close resolves undefined exactly once, and a late Save cannot change it", async () => {
		const { app, editors, importEditor } = setup();
		const modal = new RuleEditorModal(app, "import", editors);
		const settle = vi.fn();
		const p = modal.show().then(settle);
		modal.close();
		modal.close();
		await p;
		expect(settle).toHaveBeenCalledTimes(1);
		expect(settle).toHaveBeenCalledWith(undefined);
		importEditor.done!(IMPORT_RULE);
		await expect(p).resolves.toBeUndefined();
		expect(settle).toHaveBeenCalledTimes(1);
	});

	it("edit derives the editor from rule.direction, never the create form, on a mismatching direction", () => {
		const { app, editors, importEditor, exportEditor } = setup();
		const modal = new RuleEditorModal(app, "export", editors, IMPORT_RULE);
		void modal.show();
		expect(importEditor.renderForEdit).toHaveBeenCalledWith(modal.contentEl, IMPORT_RULE, expect.any(Function));
		expect(importEditor.renderForCreate).not.toHaveBeenCalled();
		expect(exportEditor.renderForCreate).not.toHaveBeenCalled();
		expect(exportEditor.renderForEdit).not.toHaveBeenCalled();
		expect(modal.titleEl.textContent).toBe("Edit import rule");
	});

	it("static open() returns the promise", async () => {
		const { app, editors, importEditor } = setup();
		const p = RuleEditorModal.open(app, "import", editors);
		importEditor.done!(IMPORT_RULE);
		await expect(p).resolves.toBe(IMPORT_RULE);
	});
});
