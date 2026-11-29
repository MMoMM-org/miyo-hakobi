// RuleEditorModal — modal shell hosting the import/export rule editors.
//
// WHY this file exists: declarative settings (Obsidian 1.13) have no inline
// editor slot, so rule add/edit moves into a modal that wraps the existing
// editors unchanged. The modal is promise-returning (like ConfirmModal) so
// callers can `await` the saved rule. The promise settles exactly once: Save
// resolves with the rule, Cancel/Escape/backdrop resolve undefined.
//
// Refs: SDD/ADR-5, T2.7

import { Modal } from "obsidian";
import type { App } from "obsidian";
import type { Rule } from "../../types/index";

/** Structural slice of an editor the modal needs. */
export interface ModalEditor<R extends Rule> {
	renderForCreate(el: HTMLElement, onDone: (created: Rule | undefined) => void): void;
	renderForEdit(el: HTMLElement, rule: R, onDone: (updated: Rule | undefined) => void): void;
}

export interface RuleEditors {
	importEditor: ModalEditor<Extract<Rule, { direction: "import" }>>;
	exportEditor: ModalEditor<Extract<Rule, { direction: "export" }>>;
}

export class RuleEditorModal extends Modal {
	private settled = false;
	private resolve!: (value: Rule | undefined) => void;
	private readonly result: Promise<Rule | undefined>;

	constructor(
		app: App,
		private readonly direction: "import" | "export",
		private readonly editors: RuleEditors,
		private readonly rule?: Rule,
	) {
		super(app);
		this.result = new Promise<Rule | undefined>((res) => {
			this.resolve = res;
		});
	}

	/** Open a modal and resolve with the saved rule, or undefined if dismissed. */
	static open(
		app: App,
		direction: "import" | "export",
		editors: RuleEditors,
		rule?: Rule,
	): Promise<Rule | undefined> {
		return new RuleEditorModal(app, direction, editors, rule).show();
	}

	/** Named `show` (not `open`) to avoid overriding the void-returning base. */
	show(): Promise<Rule | undefined> {
		this.open();
		return this.result;
	}

	onOpen(): void {
		// An existing rule's own direction wins over the `direction` argument,
		// so "Edit" can never render the create form of the other editor.
		const direction = this.rule?.direction ?? this.direction;
		this.titleEl.textContent = `${this.rule !== undefined ? "Edit" : "New"} ${direction} rule`;
		this.contentEl.empty();

		const onDone = (rule: Rule | undefined): void => {
			this.settle(rule);
			this.close();
		};

		const rule = this.rule;
		if (rule === undefined) {
			const editor = direction === "import" ? this.editors.importEditor : this.editors.exportEditor;
			editor.renderForCreate(this.contentEl, onDone);
		} else if (rule.direction === "import") {
			this.editors.importEditor.renderForEdit(this.contentEl, rule, onDone);
		} else {
			this.editors.exportEditor.renderForEdit(this.contentEl, rule, onDone);
		}
	}

	onClose(): void {
		// Escape / backdrop / programmatic close: settle undefined if not yet saved.
		this.settle(undefined);
		this.contentEl.empty();
	}

	private settle(value: Rule | undefined): void {
		if (this.settled) return;
		this.settled = true;
		this.resolve(value);
	}
}
