// ConfirmModal — shared yes/no confirmation dialog for destructive actions.
//
// WHY this file exists:
// Several settings flows need the same "are you sure?" step (purging the audit
// log today, deleting a rule next). Keeping one dialog here means every caller
// gets identical Promise semantics and styling, and the settings definitions do not
// own UI that other surfaces need. Production wiring passes it as the `confirm`
// seam: `(msg) => new ConfirmModal(app, msg).show()`.

import { Modal } from "obsidian";
import type { App } from "obsidian";

export interface ConfirmModalOptions {
	/** Label of the destructive confirm button. Defaults to "Purge". */
	readonly confirmLabel?: string;
}

export class ConfirmModal extends Modal {
	private readonly message: string;
	private readonly confirmLabel: string;
	private resolve!: (value: boolean) => void;
	readonly result: Promise<boolean>;

	constructor(app: App, message: string, options: ConfirmModalOptions = {}) {
		super(app);
		this.message = message;
		this.confirmLabel = options.confirmLabel ?? "Purge";
		this.result = new Promise<boolean>((res) => {
			this.resolve = res;
		});
	}

	/**
	 * Opens the modal and returns a Promise that resolves with the user's choice.
	 * Named `show()` rather than `open()` to avoid the no-misused-promises
	 * lint error that arises from overriding a void-returning base method with
	 * a Promise-returning override. Production wiring calls `modal.show()`.
	 */
	show(): Promise<boolean> {
		this.open();
		return this.result;
	}

	onOpen(): void {
		this.contentEl.empty();

		const p = this.contentEl.ownerDocument.createElement("p");
		p.textContent = this.message;
		this.contentEl.appendChild(p);

		const row = this.contentEl.ownerDocument.createElement("div");
		this.contentEl.appendChild(row);

		const confirmBtn = this.contentEl.ownerDocument.createElement("button");
		confirmBtn.textContent = this.confirmLabel;
		confirmBtn.classList.add("mod-warning");
		confirmBtn.addEventListener("click", () => {
			this.resolve(true);
			this.close();
		});
		row.appendChild(confirmBtn);

		const cancelBtn = this.contentEl.ownerDocument.createElement("button");
		cancelBtn.textContent = "Cancel";
		cancelBtn.addEventListener("click", () => {
			this.resolve(false);
			this.close();
		});
		row.appendChild(cancelBtn);
	}

	onClose(): void {
		// If the user closes via ESC / backdrop, resolve false so the Promise settles.
		// Settling an already-resolved Promise is a no-op, so confirm/cancel stay final.
		this.resolve(false);
	}
}
