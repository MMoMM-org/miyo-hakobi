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
		const editing = this.rule !== undefined;
		this.titleEl.textContent = `${editing ? "Edit" : "New"} ${this.direction} rule`;
		this.contentEl.empty();

		const onDone = (rule: Rule | undefined): void => {
			this.settle(rule);
			this.close();
		};

		if (this.direction === "import") {
			if (this.rule !== undefined && this.rule.direction === "import") {
				this.editors.importEditor.renderForEdit(this.contentEl, this.rule, onDone);
			} else {
				this.editors.importEditor.renderForCreate(this.contentEl, onDone);
			}
		} else if (this.rule !== undefined && this.rule.direction === "export") {
			this.editors.exportEditor.renderForEdit(this.contentEl, this.rule, onDone);
		} else {
			this.editors.exportEditor.renderForCreate(this.contentEl, onDone);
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
