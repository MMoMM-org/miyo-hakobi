// ExportRuleEditor — settings editor form for ExportRule variants.
//
// WHY this file exists: renders the form for creating and editing
// ExportFolderRule, ExportTagRule, and ExportNoteRule entries inside the
// RuleEditorModal. The source-type radio (folder | tag | note) swaps out the
// picker subsection, but never destroys the rest of the form — so the user's
// destination path, everyMinutes, action, onCollision, dryRun values are
// preserved when toggling source type. flattenOnTarget is visible for folder
// and tag types; it is hidden (but forced to false) for note type.
//
// Swappable rows are rendered as direct children of the container (placed
// before an invisible comment anchor), never inside wrapper divs: Obsidian
// draws the row separator only between adjacent .setting-item siblings (#37).
//
// Refs: PRD/F2, SDD/ADR-10, T3.7

import { Setting } from "obsidian";
import { validateRule } from "../../domain/rule";
import { validateRuleAtSave } from "../../domain/scope";
import { newRuleId } from "../../domain/ruleId";

import type {
	Rule,
	RuleId,
	ExportRule,
} from "../../types/index";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ExportSourceType = "folder" | "tag" | "note";

export interface ExportRuleEditorDeps {
	ruleStore: {
		add(rule: Rule): Promise<Rule[]>;
		update(id: RuleId, partial: Partial<ExportRule>): Promise<Rule[]>;
		/** Used to detect a rule deleted elsewhere (e.g. another device) mid-edit. */
		getById(id: RuleId): Rule | undefined;
	};
	/** Notice sink for the missing-rule guard. */
	notices: { transient(message: string): void };
	deviceStore: {
		setEnabled(ruleId: RuleId, enabled: boolean): Promise<void>;
		markCreatedHere(ruleId: RuleId): Promise<void>;
	};
	vaultRoot: string;
	pluginDir: string;
	/** Optional: opens an OS folder picker and returns the chosen path. */
	chooseFsFolder?: () => Promise<string | undefined>;
	/**
	 * Optional vault folder picker. Returns the chosen folder's vault-relative
	 * path (the vault root resolves to ""), or undefined if the user closed
	 * without choosing. Wired in main.ts to VaultFolderPickerModal.pick(...).
	 * When absent, the source-folder field is a plain text input — acceptable
	 * for environments without a modal harness (e.g. some unit tests).
	 */
	chooseVaultFolder?: () => Promise<string | undefined>;
	/** Optional: wires an Obsidian note-path suggester to a text input. */
	notePathSuggester?: (input: HTMLInputElement, currentValue: string) => void;
	/** Injectable rule-ID generator — defaults to newRuleId(). */
	newRuleId?: () => RuleId;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * A slot in the container whose rows can be replaced in place. Rows are kept
 * as direct container children (inserted before a comment anchor) so the
 * sibling-based separator rule keeps working.
 */
interface RowSlot {
	/** Remove the current rows and render new ones via build() at the slot. */
	fill(build: (containerEl: HTMLElement) => Setting[]): void;
}

function createRowSlot(containerEl: HTMLElement): RowSlot {
	const anchor = containerEl.ownerDocument.createComment("hakobi-row-slot");
	containerEl.appendChild(anchor);
	let rows: HTMLElement[] = [];
	return {
		fill(build) {
			for (const row of rows) row.remove();
			// Setting appends to the container; move each new row up to the anchor.
			rows = build(containerEl).map((setting) => setting.settingEl);
			for (const row of rows) containerEl.insertBefore(row, anchor);
		},
	};
}

// ---------------------------------------------------------------------------
// ExportRuleEditor
// ---------------------------------------------------------------------------

export class ExportRuleEditor {
	private readonly deps: ExportRuleEditorDeps;

	constructor(deps: ExportRuleEditorDeps) {
		this.deps = deps;
	}

	// -------------------------------------------------------------------------
	// Public API
	// -------------------------------------------------------------------------

	/** Render the create form into containerEl. onDone receives the created Rule
	 *  or undefined when the user cancels. */
	renderForCreate(
		containerEl: HTMLElement,
		onDone: (created: Rule | undefined) => void,
	): void {
		this._render(containerEl, undefined, onDone);
	}

	/** Render the edit form pre-populated with an existing ExportRule. onDone
	 *  receives the updated Rule or undefined when the user cancels. */
	renderForEdit(
		containerEl: HTMLElement,
		rule: ExportRule,
		onDone: (updated: Rule | undefined) => void,
	): void {
		this._render(containerEl, rule, onDone);
	}

	// -------------------------------------------------------------------------
	// Core render
	// -------------------------------------------------------------------------

	private _render(
		containerEl: HTMLElement,
		existing: ExportRule | undefined,
		onDone: (result: Rule | undefined) => void,
	): void {
		// -----------------------------------------------------------------------
		// Shared mutable form state — preserved across source-type switches.
		// -----------------------------------------------------------------------

		let name = existing?.name ?? "";
		let sourceType: ExportSourceType = existing?.sourceType ?? "folder";
		let destinationPath = existing?.destinationPath ?? "";
		let everyMinutes = existing?.everyMinutes ?? 30;
		let action: "copy" | "move" = existing?.action ?? "copy";
		let onCollision: "skip" | "suffix" = existing?.onCollision ?? "skip";
		let flattenOnTarget = existing?.flattenOnTarget ?? false;
		let dryRun = existing?.dryRun ?? false;

		// Source-type-specific state (preserved across switches so switching back
		// restores previously entered values without destroying them).
		let sourceVaultPath: string =
			existing?.sourceType === "folder" ? existing.sourceVaultPath : "";
		let tags: string =
			existing?.sourceType === "tag" ? existing.tags.join(", ") : "";
		let tagMatch: "any" | "all" =
			existing?.sourceType === "tag" ? existing.tagMatch : "any";
		let sourceVaultNotePath: string =
			existing?.sourceType === "note" ? existing.sourceVaultNotePath : "";

		// -----------------------------------------------------------------------
		// Save button ref — set once the button is built.
		// -----------------------------------------------------------------------

		let saveBtn: HTMLButtonElement | null = null;

		// Error block shared in format and data-role with ImportRuleEditor.
		// Created early so evaluate() can reference it; step 10 moves it into place.
		const errorDiv = containerEl.createDiv({
			cls: "hakobi-editor-error",
			attr: { "data-role": "scope-error" },
		});

		// -----------------------------------------------------------------------
		// Helper: build the candidate rule object and validate it. Returns the
		// validated Rule on success or null on validation failure.
		// -----------------------------------------------------------------------

		const evaluate = (): { rule: Rule | null; error: string } => {
			const id = existing?.id ?? (this.deps.newRuleId ?? newRuleId)();

			const base = {
				id,
				name,
				everyMinutes,
				action,
				onCollision,
				// flattenOnTarget is always false for note source type (hidden in UI).
				flattenOnTarget: sourceType === "note" ? false : flattenOnTarget,
				dryRun,
				direction: "export" as const,
			};

			let candidate: unknown;

			if (sourceType === "folder") {
				candidate = {
					...base,
					sourceType: "folder" as const,
					sourceVaultPath,
					destinationPath,
				};
			} else if (sourceType === "tag") {
				const parsedTags = tags
					.split(",")
					.map((t) => t.trim())
					.filter((t) => t.length > 0);
				candidate = {
					...base,
					sourceType: "tag" as const,
					tags: parsedTags,
					tagMatch,
					destinationPath,
				};
			} else {
				candidate = {
					...base,
					sourceType: "note" as const,
					sourceVaultNotePath,
					destinationPath,
				};
			}

			const result = validateRule(candidate);
			if (!result.ok) {
				const first = result.errors[0];
				return {
					rule: null,
					error: first ? `${first.path}: ${first.message}` : "Rule is invalid",
				};
			}

			const scopeResult = validateRuleAtSave(result.value, this.deps.vaultRoot, this.deps.pluginDir);
			if (!scopeResult.ok) {
				return {
					rule: null,
					error: scopeResult.errors.detail ?? scopeResult.errors.reason,
				};
			}

			return { rule: result.value, error: "" };
		};

		const buildCandidate = (): Rule | null => evaluate().rule;

		// -----------------------------------------------------------------------
		// Helper: update Save button disabled state.
		// -----------------------------------------------------------------------

		const refreshSave = (): void => {
			if (saveBtn === null) return;
			const { rule, error } = evaluate();
			errorDiv.textContent = error;
			saveBtn.disabled = rule === null;
		};

		// -----------------------------------------------------------------------
		// Helper: build the picker rows for the current source type. They sit
		// between the source-type row and the destination row, so switching
		// source-type only replaces these rows.
		// -----------------------------------------------------------------------

		const buildPickerRows = (parentEl: HTMLElement): Setting[] => {
			if (sourceType === "folder") {
				let srcVaultInputEl: HTMLInputElement | undefined;
				const folderSetting = new Setting(parentEl)
					.setName("Source vault folder")
					.setDesc("Vault-relative path to export (e.g. Notes/projects).")
					.addText((text) => {
						srcVaultInputEl = text.inputEl;
						text.inputEl.setAttribute("data-field", "sourceVaultPath");
						text
							.setPlaceholder("Notes/projects")
							.setValue(sourceVaultPath)
							.onChange((v) => {
								sourceVaultPath = v;
								refreshSave();
							});
					})
					.addButton((btn) => {
						btn.buttonEl.setAttribute("data-action", "pick-source-vault");
						btn.setButtonText("Pick").onClick(async () => {
							if (!this.deps.chooseVaultFolder) return;
							const chosen = await this.deps.chooseVaultFolder();
							if (chosen === undefined) return;
							sourceVaultPath = chosen;
							if (srcVaultInputEl !== undefined) {
								srcVaultInputEl.value = chosen;
								srcVaultInputEl.dispatchEvent(new Event("input"));
							}
							refreshSave();
						});
					});
				return [folderSetting];
			}

			if (sourceType === "tag") {
				const tagsSetting = new Setting(parentEl)
					.setName("Tags")
					.setDesc("Comma-separated tags to export (each must start with #).")
					.addText((text) => {
						text
							.setPlaceholder("Project, work")
							.setValue(tags)
							.onChange((v) => {
								tags = v;
								refreshSave();
							});
					});

				const tagMatchSetting = new Setting(parentEl)
					.setName("Tag match")
					.setDesc("Export notes matching any of the tags, or all of them.")
					.addDropdown((dd) => {
						dd.addOption("any", "Any")
							.addOption("all", "All")
							.setValue(tagMatch)
							.onChange((v) => {
								if (v === "any" || v === "all") tagMatch = v;
								refreshSave();
							});
					});
				return [tagsSetting, tagMatchSetting];
			}

			const noteSetting = new Setting(parentEl)
				.setName("Source note path")
				.setDesc("Vault-relative path to the note to export (e.g. Daily/2026-05-01.md).")
				.addText((text) => {
					text
						.setPlaceholder("daily/2026-05-01.md")
						.setValue(sourceVaultNotePath)
						.onChange((v) => {
							sourceVaultNotePath = v;
							refreshSave();
						});
					if (this.deps.notePathSuggester) {
						this.deps.notePathSuggester(text.inputEl, sourceVaultNotePath);
					}
				});
			return [noteSetting];
		};

		// -----------------------------------------------------------------------
		// Helper: build the flattenOnTarget row.
		// Visible for folder and tag; absent for note.
		// -----------------------------------------------------------------------

		const buildFlattenRows = (parentEl: HTMLElement): Setting[] => {
			if (sourceType === "note") return [];

			const flattenSetting = new Setting(parentEl)
				.setName("Flatten on target")
				.setDesc("Copy all files into a single destination folder (no subfolders).")
				.addToggle((toggle) => {
					toggle
						.setValue(flattenOnTarget)
						.onChange((v) => {
							flattenOnTarget = v;
							refreshSave();
						});
				});
			return [flattenSetting];
		};

		// -----------------------------------------------------------------------
		// Build the form
		// -----------------------------------------------------------------------

		// 1. Name
		new Setting(containerEl)
			.setName("Name")
			.setDesc("A human-readable label for this rule.")
			.addText((text) => {
				text
					.setPlaceholder("My export rule")
					.setValue(name)
					.onChange((v) => {
						name = v;
						refreshSave();
					});
			});

		// 2. Source type
		new Setting(containerEl)
			.setName("Source type")
			.setDesc("What to export: a vault folder, notes with specific tags, or a single note.")
			.addDropdown((dd) => {
				dd.addOption("folder", "Vault folder")
					.addOption("tag", "By tag")
					.addOption("note", "Single note")
					.setValue(sourceType)
					.onChange((v) => {
						if (v === "folder" || v === "tag" || v === "note") sourceType = v;
						pickerSlot.fill(buildPickerRows);
						flattenSlot.fill(buildFlattenRows);
						refreshSave();
					});
			});

		// 3. Picker rows — replaced in place on source-type change.
		const pickerSlot = createRowSlot(containerEl);
		pickerSlot.fill(buildPickerRows);

		// 4. Destination path (FS absolute) + Browse button.
		let destInputEl: HTMLInputElement | undefined;
		new Setting(containerEl)
			.setName("Destination path")
			.setDesc("Absolute filesystem path where files will be exported.")
			.addText((text) => {
				destInputEl = text.inputEl;
				text
					.setPlaceholder("/users/me/backup")
					.setValue(destinationPath)
					.onChange((v) => {
						destinationPath = v;
						refreshSave();
					});
			})
			.addButton((btn) => {
				btn.setButtonText("Browse…").onClick(async () => {
					if (!this.deps.chooseFsFolder) return;
					const chosen = await this.deps.chooseFsFolder();
					if (chosen !== undefined) {
						destinationPath = chosen;
						if (destInputEl !== undefined) {
							destInputEl.value = chosen;
							destInputEl.dispatchEvent(new Event("input"));
						}
						refreshSave();
					}
				});
			});

		// 5. Run every (minutes)
		new Setting(containerEl)
			.setName("Run every (minutes)")
			.setDesc("How often this rule runs automatically. Minimum: 1 minute.")
			.addText((text) => {
				text.inputEl.type = "number";
				text.inputEl.min = "1";
				text
					.setValue(String(everyMinutes))
					.onChange((v) => {
						const parsed = parseInt(v, 10);
						everyMinutes = isNaN(parsed) ? 0 : parsed;
						refreshSave();
					});
			});

		// 6. Action
		new Setting(containerEl)
			.setName("Action")
			.setDesc("Copy leaves the source file; move removes it after a successful transfer.")
			.addDropdown((dd) => {
				dd.addOption("copy", "Copy")
					.addOption("move", "Move")
					.setValue(action)
					.onChange((v) => {
						if (v === "copy" || v === "move") action = v;
						refreshSave();
					});
			});

		// 7. On collision
		new Setting(containerEl)
			.setName("On collision")
			.setDesc("What to do when a file with the same name already exists at the destination.")
			.addDropdown((dd) => {
				dd.addOption("skip", "Skip")
					.addOption("suffix", "Add suffix")
					.setValue(onCollision)
					.onChange((v) => {
						if (v === "skip" || v === "suffix") onCollision = v;
						refreshSave();
					});
			});

		// 8. Flatten on target (conditionally shown) — replaced in place.
		const flattenSlot = createRowSlot(containerEl);
		flattenSlot.fill(buildFlattenRows);

		// 9. Dry run
		new Setting(containerEl)
			.setName("Dry run")
			.setDesc("Simulate the transfer without writing any files.")
			.addToggle((toggle) => {
				toggle.setValue(dryRun).onChange((v) => {
					dryRun = v;
					refreshSave();
				});
			});

		// 10. Error block, then Save + Cancel buttons
		containerEl.appendChild(errorDiv);
		const buttonSetting = new Setting(containerEl);

		buttonSetting.addButton((btn) => {
			saveBtn = btn.buttonEl;
			saveBtn.disabled = true;
			btn
				.setButtonText("Save")
				.setCta()
				.onClick(async () => {
					const rule = buildCandidate();
					if (rule === null) return;

					if (existing !== undefined) {
						// Guard against a rule deleted while the editor was open.
						if (this.deps.ruleStore.getById(existing.id) === undefined) {
							this.deps.notices.transient("This rule no longer exists");
							onDone(undefined);
							return;
						}
						// Edit mode: merge the validated rule onto the existing id.
						// buildCandidate always returns an ExportRule in this editor.
						const updatedRule: ExportRule = { ...(rule as ExportRule), id: existing.id };
						const { id: _discardedId, ...partial } = updatedRule;
						void _discardedId;
						await this.deps.ruleStore.update(existing.id, partial);
						onDone(updatedRule);
					} else {
						// Create mode: persist and mark created on this device.
						await this.deps.ruleStore.add(rule);
						await this.deps.deviceStore.markCreatedHere(rule.id);
						onDone(rule);
					}
				});
		});

		buttonSetting.addButton((btn) => {
			btn.setButtonText("Cancel").onClick(() => {
				onDone(undefined);
			});
		});

		// Initial validation — sets Save disabled state correctly.
		refreshSave();
	}
}
