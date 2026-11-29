// ConfirmModal.test.ts — unit tests for the shared confirmation dialog.
//
// Covers the Promise contract that every destructive caller (audit purge today,
// rule delete later) relies on: confirm → true, cancel / Escape / close → false,
// settle-once, and the configurable confirm label (default "Purge").

import { describe, it, expect } from "vitest";

import { App } from "obsidian";

import { ConfirmModal } from "../../src/ui/ConfirmModal";

function buttonByText(modal: ConfirmModal, text: string): HTMLButtonElement {
	const buttons = Array.from(modal.contentEl.querySelectorAll("button"));
	const found = buttons.find((b) => b.textContent === text);
	if (!found) throw new Error(`button "${text}" not rendered`);
	return found;
}

describe("ConfirmModal", () => {
	it("resolves true when the confirm button is clicked", async () => {
		const modal = new ConfirmModal(new App(), "Really?");
		const result = modal.show();
		buttonByText(modal, "Purge").click();
		await expect(result).resolves.toBe(true);
	});

	it("resolves false when Cancel is clicked", async () => {
		const modal = new ConfirmModal(new App(), "Really?");
		const result = modal.show();
		buttonByText(modal, "Cancel").click();
		await expect(result).resolves.toBe(false);
	});

	it("resolves false when closed via Escape / backdrop (onClose)", async () => {
		const modal = new ConfirmModal(new App(), "Really?");
		const result = modal.show();
		modal.close();
		await expect(result).resolves.toBe(false);
	});

	it("settles only once: a later Cancel or close cannot flip a confirmed result", async () => {
		const modal = new ConfirmModal(new App(), "Really?");
		const result = modal.show();
		buttonByText(modal, "Purge").click();
		buttonByText(modal, "Cancel").click();
		modal.close();
		await expect(result).resolves.toBe(true);
	});

	it("renders the message and marks the confirm button as warning/destructive", () => {
		const modal = new ConfirmModal(new App(), "Purge all audit log entries?");
		modal.show();
		expect(modal.contentEl.querySelector("p")?.textContent).toBe(
			"Purge all audit log entries?",
		);
		expect(buttonByText(modal, "Purge").classList.contains("mod-warning")).toBe(true);
	});

	it("defaults the confirm label to Purge", () => {
		const modal = new ConfirmModal(new App(), "Really?");
		modal.show();
		expect(buttonByText(modal, "Purge")).toBeDefined();
	});

	it("uses confirmLabel in place of Purge (e.g. for deleting a rule)", async () => {
		const modal = new ConfirmModal(new App(), "Delete this rule?", {
			confirmLabel: "Delete",
		});
		const result = modal.show();
		expect(
			Array.from(modal.contentEl.querySelectorAll("button")).some(
				(b) => b.textContent === "Purge",
			),
		).toBe(false);
		buttonByText(modal, "Delete").click();
		await expect(result).resolves.toBe(true);
	});
});
