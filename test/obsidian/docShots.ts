// docShots.ts — the pure half of `npm run docs:screenshots`
// (scripts/docs-screenshots.ts): the registry of the user docs' pictures, the
// argument parser, and the page snippets the run evaluates over CDP.
// Snippets only embed fixed identifiers (checked by `textLiteral`), never
// data from outside the repo. Unit-tested in docShots.test.ts; the CDP loop
// itself needs a real Obsidian (macOS host).
// Pattern ported from obsidian-manabi's test/live/{docShots,docScenes}.ts.

import { PLUGIN_ID_JS } from "./session";

/** What a shot captures: the whole settings dialog, its content pane, or the dialog on top (the rule editor). */
export type ShotRegion = "settings" | "settings-content" | "dialog";

export interface DocShot {
	/** File name under assets/, without `.png`. */
	name: string;
	region: ShotRegion;
	/** A settings page entry to open first ("Import rules" / "Export rules"). */
	page?: string;
	/** A rule whose Edit button to click on that page (opens the rule editor). */
	edit?: string;
}

export const DOC_SHOTS: readonly DocShot[] = [
	{ name: "hakobi_general_settings", region: "settings" },
	{ name: "hakobi_import_with_existing_rule", region: "settings-content", page: "Import rules" },
	{ name: "hakobi_import_rule", region: "dialog", page: "Import rules", edit: "Voice memos" },
	{ name: "hakobi_export_rules_with_rules", region: "settings-content", page: "Export rules" },
	{ name: "hakobi_export_folder_rule", region: "dialog", page: "Export rules", edit: "Journal backup" },
	{ name: "hakobi_export_tag_rule", region: "dialog", page: "Export rules", edit: "Publish blog drafts" },
	{ name: "hakobi_export_note_rule", region: "dialog", page: "Export rules", edit: "Reading list" },
];

export const SHOT_USAGE = "Usage: npm run docs:screenshots [-- --only <name>[,<name>…]]";

/** `--only a,b` / `--only=a,b`: the shots to take (null: all). Unknown names or arguments throw, listing the valid names. */
export function parseShotArgs(argv: readonly string[], names: readonly string[]): { only: string[] | null } {
	let only: string[] | null = null;
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i] ?? "";
		const inline = arg.startsWith("--only=") ? arg.slice("--only=".length) : null;
		if (arg !== "--only" && inline === null) throw new Error(`Unknown argument "${arg}". ${SHOT_USAGE}`);
		const value = inline ?? argv[++i] ?? "";
		const list = value.split(",").map((n) => n.trim()).filter((n) => n !== "");
		if (list.length === 0) throw new Error(`--only needs shot names, e.g. --only ${names[0] ?? "<name>"}`);
		for (const name of list) if (!names.includes(name)) throw new Error(`Unknown shot "${name}". Valid names: ${names.join(", ")}`);
		only = [...new Set([...(only ?? []), ...list])];
	}
	return { only };
}

/** A quoted JS string literal for fixed UI text and tokens; refuses anything that would need escaping. */
export function textLiteral(text: string): string {
	if (!/^[A-Za-z0-9 _-]+$/.test(text)) throw new Error(`Not a plain UI text: ${JSON.stringify(text)}`);
	return `"${text}"`;
}

/** The documents of every Obsidian window (the settings may live in their own on newer builds). */
const DOCS = `(() => {
	const s = app.setting;
	const all = [document, s?.containerEl?.ownerDocument, s?.modalEl?.ownerDocument];
	app.workspace.iterateAllLeaves?.((l) => all.push(l.view?.containerEl?.ownerDocument));
	return [...new Set(all.filter(Boolean))];
})()`;

/** The settings' root element in whichever window shows it, or null. */
const SETTINGS_ROOT = `(() => {
	for (const d of ${DOCS}) {
		const hit = d.querySelector(".modal.mod-settings") || d.querySelector(".vertical-tab-content-container");
		if (hit) return hit.closest(".modal.mod-settings") || hit.parentElement || hit;
	}
	return null;
})()`;

/** The topmost dialog that is not the settings, or null. */
const TOP_DIALOG = `(() => {
	let top = null;
	for (const d of ${DOCS}) for (const m of d.querySelectorAll(".modal-container .modal:not(.mod-settings)")) top = m;
	return top;
})()`;

/** Closes dialogs and the settings and clears notices. */
export function closeAllSnippet(): string {
	return `(() => {
		let top;
		while ((top = ${TOP_DIALOG})) { const b = top.querySelector(".modal-close-button"); if (!b) break; b.click(); }
		app.setting?.close?.();
		for (const d of ${DOCS}) d.querySelectorAll(".notice").forEach((n) => n.remove());
		return true;
	})()`;
}

/** Opens Hakobi's settings tab. */
export function openSettingsSnippet(): string {
	return `(() => { app.setting.open(); app.setting.openTabById(${PLUGIN_ID_JS}); return true; })()`;
}

/** True once a settings row named `name` is shown (the tab or page has rendered). */
export function rowShownSnippet(name: string): string {
	return `(() => { const r = ${SETTINGS_ROOT}; return !!r && [...r.querySelectorAll(".setting-item-name")].some((n) => n.textContent.trim() === ${textLiteral(name)}); })()`;
}

/** Clicks the settings row named `name` (a page entry); false when there is none. */
export function openPageSnippet(name: string): string {
	return `(() => {
		const r = ${SETTINGS_ROOT};
		const row = r && [...r.querySelectorAll(".setting-item")].find((i) => i.querySelector(".setting-item-name")?.textContent.trim() === ${textLiteral(name)});
		row?.click();
		return !!row;
	})()`;
}

/** Clicks the Edit button of the rule row named `rule`; false when there is none. */
export function editRuleSnippet(rule: string): string {
	return `(() => {
		const r = ${SETTINGS_ROOT};
		const row = r && [...r.querySelectorAll(".setting-item")].find((i) => i.querySelector(".setting-item-name")?.textContent.trim() === ${textLiteral(rule)});
		const edit = row && row.querySelector('[aria-label="Edit"]');
		edit?.click();
		return !!edit;
	})()`;
}

/** True once a dialog other than the settings is open. */
export function dialogShownSnippet(): string {
	return `!!${TOP_DIALOG}`;
}

const REGION_ELEMENT: Record<ShotRegion, string> = {
	settings: SETTINGS_ROOT,
	"settings-content": `(() => { const r = ${SETTINGS_ROOT}; return r && r.querySelector(".vertical-tab-content"); })()`,
	dialog: TOP_DIALOG,
};

/** Hides caret, tooltips, notices and the status bar; blurs the focus. */
const CLEAN_CSS = "*, *::before, *::after { caret-color: transparent !important; } .tooltip, .notice-container, .notice, .status-bar { display: none !important; }";
const MARK = "data-hakobi-shot";
/** Margin kept around a settings page's content when its empty space is trimmed. */
const CONTENT_PAD = 24;
if (/["\\\n]/.test(CLEAN_CSS)) throw new Error("CLEAN_CSS must not need escaping");

export interface RegionProbe {
	found: boolean;
	/** True when the region lives in the main window (its CDP target is the vault window's). */
	inMain: boolean;
	rect: { x: number; y: number; width: number; height: number };
	/** Content height hidden by the region's scroller; the run grows the viewport by it. */
	overflow: number;
}

/**
 * Finds the region, marks its window with `token` (so the run can find that
 * window's CDP target) and applies the clean state there. Returns its probe.
 * A settings page ("settings-content") is trimmed to its content plus a margin.
 */
export function probeRegionSnippet(region: ShotRegion, token: string): string {
	return `(() => {
		const el = ${REGION_ELEMENT[region]};
		if (!el) return { found: false, inMain: true, rect: { x: 0, y: 0, width: 0, height: 0 }, overflow: 0 };
		const doc = el.ownerDocument;
		doc.documentElement.setAttribute(${textLiteral(MARK)}, ${textLiteral(token)});
		let style = doc.querySelector("style[" + ${textLiteral(MARK)} + "]");
		if (!style) { style = doc.createElement("style"); style.setAttribute(${textLiteral(MARK)}, ""); doc.head.append(style); }
		style.textContent = "${CLEAN_CSS}";
		if (doc.activeElement && doc.activeElement !== doc.body) doc.activeElement.blur();
		const scroller = el.matches(".vertical-tab-content") ? el : el.querySelector(".vertical-tab-content") || el.querySelector(".modal-content") || el;
		let b = el.getBoundingClientRect();
		if (${region === "settings-content" ? "true" : "false"}) {
			let c = el;
			while (c.children.length === 1) c = c.children[0];
			const parts = [...c.children].map((k) => k.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
			if (parts.length > 0) {
				const pad = ${CONTENT_PAD};
				const left = Math.max(b.left, Math.min(...parts.map((r) => r.left)) - pad);
				const top = Math.max(b.top, Math.min(...parts.map((r) => r.top)) - pad);
				const right = Math.min(b.right, Math.max(...parts.map((r) => r.right)) + pad);
				const bottom = Math.min(b.bottom, Math.max(...parts.map((r) => r.bottom)) + pad);
				b = { x: left, y: top, width: right - left, height: bottom - top };
			}
		}
		return {
			found: true,
			inMain: doc === document,
			rect: { x: Math.floor(b.x), y: Math.floor(b.y), width: Math.ceil(b.width), height: Math.ceil(b.height) },
			overflow: Math.max(0, scroller.scrollHeight - scroller.clientHeight),
		};
	})()`;
}

/** True in the window marked with `token`. */
export function markedSnippet(token: string): string {
	return `document.documentElement.getAttribute(${textLiteral(MARK)}) === ${textLiteral(token)}`;
}

/** Removes the mark and the clean state from every window. */
export function unmarkSnippet(): string {
	return `(() => {
		for (const d of ${DOCS}) { d.documentElement.removeAttribute(${textLiteral(MARK)}); d.querySelectorAll("style[" + ${textLiteral(MARK)} + "]").forEach((s) => s.remove()); }
		return true;
	})()`;
}

/** Switches to the light base theme (the docs' pictures are all light). */
export function lightThemeSnippet(): string {
	return `(() => {
		if (typeof app.changeTheme === "function") app.changeTheme("moonstone");
		else if (typeof app.setTheme === "function") app.setTheme("moonstone");
		for (const d of ${DOCS}) { d.body.classList.remove("theme-dark"); d.body.classList.add("theme-light"); }
		return true;
	})()`;
}

/** Viewport height that shows `overflow` more content than `base`, capped. */
export function grownHeight(base: number, overflow: number, cap: number): number {
	return Math.min(cap, base + (overflow > 0 ? overflow + 24 : 0));
}
