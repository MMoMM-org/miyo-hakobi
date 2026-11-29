/**
 * Obsidian API mock for unit testing.
 *
 * Convergent shape from Kado v0.7.x and miyo-tomo-hashi: realistic enough
 * that SettingsTab UI tests, Modal/View tests, and lifecycle/cleanup tests
 * can run without an actual Obsidian runtime. Extend as needed when adding
 * new Obsidian API usage.
 *
 * Key behaviours:
 * - augmentEl(): mounts Obsidian's `createEl/createDiv/createSpan/empty/
 *   addClass/removeClass/toggleClass` helpers onto plain DOM elements.
 * - Setting + UI components (Text/Toggle/Button/Dropdown) attach real DOM
 *   nodes and fire real events, so tests can dispatch clicks and inputs
 *   against `inputEl` / `toggleEl` / `buttonEl` / `selectEl`.
 * - Plugin: tracks register() callbacks; `_runCleanup()` simulates onunload.
 * - Notice: tracks instances via `Notice._instances` (reset with `Notice._reset()`).
 */

import { vi } from "vitest";

// --- Core types ---

export interface TagCache {
	tag: string;
	position?: unknown;
}

export interface CachedMetadata {
	tags?: TagCache[];
	frontmatter?: Record<string, unknown>;
}

// --- App & Workspace ---

export class Component {
	// registerDomEvent: spies on the call AND wires the listener for real,
	// so production code that switches from raw addEventListener to
	// registerDomEvent keeps test-fired clicks (el.click(), dispatchEvent)
	// working. Cleanup is enqueued on the Plugin _cleanupFns list (when the
	// component is also a Plugin) by being overridden in Plugin's constructor.
	registerDomEvent: (
		el: EventTarget,
		type: string,
		callback: (ev: Event) => void,
	) => void = vi.fn(
		(el: EventTarget, type: string, callback: (ev: Event) => void) => {
			el.addEventListener(type, callback);
		},
	);
	registerEvent = vi.fn();
	// registerInterval: tracks call args for spy assertions AND pushes a
	// clearInterval cleanup onto the Plugin's _cleanupFns list so that
	// _runCleanup() faithfully replicates the real Obsidian Plugin.unload()
	// behaviour (which calls window.clearInterval on every registered ID).
	// The implementation is injected by Plugin below; Component only declares
	// the placeholder so subclass code can reference `this.registerInterval`.
	registerInterval: (id: number) => number = vi.fn();
}

export class App {
	vault = {
		getRoot: vi.fn(() => new TFolder()),
		getAbstractFileByPath: vi.fn(),
		getFileByPath: vi.fn(),
		read: vi.fn(),
		cachedRead: vi.fn(),
		create: vi.fn(),
		modify: vi.fn(),
		// process: atomic read-modify-write. The transform callback receives the
		// current file content as a string and must return the new content.
		// Tests stub this via vi.mocked(app.vault.process).mockImplementation(...)
		// when they need realistic behaviour; otherwise it returns undefined.
		process: vi.fn(),
		delete: vi.fn(),
		trash: vi.fn(),
		readBinary: vi.fn(),
		createBinary: vi.fn(),
		modifyBinary: vi.fn(),
		getMarkdownFiles: vi.fn(() => [] as TFile[]),
		getFiles: vi.fn(() => [] as TFile[]),
		getAllLoadedFiles: vi.fn(() => [] as (TFile | TFolder)[]),
		createFolder: vi.fn(async (_path: string) => {}),
		adapter: {
			read: vi.fn(),
			write: vi.fn(),
			exists: vi.fn(),
			stat: vi.fn(async () => null),
			rename: vi.fn(),
			remove: vi.fn(),
			getBasePath: vi.fn(() => "/vault"),
		},
		configDir: ".obsidian",
	};
	fileManager = {
		processFrontMatter: vi.fn(),
		trashFile: vi.fn(async () => {}),
	};
	workspace = {
		getActiveViewOfType: vi.fn(),
		getActiveFile: vi.fn((): TFile | null => null),
		on: vi.fn(),
		off: vi.fn(),
		getLeavesOfType: vi.fn(() => []),
		openLinkText: vi.fn(async () => {}),
		// Real Obsidian invokes the callback once the workspace layout is
		// available. The mock fires it synchronously so onload() code paths
		// that schedule work behind onLayoutReady are exercised by tests.
		onLayoutReady: vi.fn((cb: () => void) => cb()),
	};
	metadataCache = {
		getFileCache: vi.fn((_file: TFile): CachedMetadata | null => null),
		on: vi.fn(),
	};
}

// --- Plugin ---

export class Plugin extends Component {
	app: App;
	manifest = { id: "test-plugin", name: "Test Plugin", version: "0.0.0" };
	// _cleanupFns is intentionally accessible (underscore-prefixed, not truly
	// private) so that lifecycle tests can assert the list is empty after
	// _runCleanup() — proving no cleanup functions were left orphaned.
	_cleanupFns: Array<() => unknown> = [];

	constructor(app?: App) {
		super();
		this.app = app ?? new App();

		// Override registerInterval with a spy that ALSO enqueues a clearInterval
		// cleanup, replicating the real Obsidian Plugin.registerInterval contract.
		// Using vi.fn().mockImplementation keeps the spy (call tracking) intact so
		// existing assertions like `expect(plugin.registerInterval).toHaveBeenCalledWith(...)`
		// continue to work.
		this.registerInterval = vi.fn().mockImplementation((id: number) => {
			this._cleanupFns.push(() => window.clearInterval(id));
			return id;
		});

		// Override registerDomEvent with a spy that wires the listener AND
		// enqueues a removeEventListener cleanup, replicating the real
		// Obsidian Plugin.registerDomEvent contract (auto-removal on unload).
		this.registerDomEvent = vi
			.fn()
			.mockImplementation(
				(el: EventTarget, type: string, callback: (ev: Event) => void) => {
					el.addEventListener(type, callback);
					this._cleanupFns.push(() => el.removeEventListener(type, callback));
				},
			);
	}

	loadData = vi.fn(async () => ({}));
	saveData = vi.fn(async () => {});
	addRibbonIcon = vi.fn(() => document.createElement("div"));
	addStatusBarItem = vi.fn(() => augmentEl(document.createElement("div")));
	addCommand = vi.fn();
	addSettingTab = vi.fn();
	register = vi.fn((fn: () => unknown) => {
		this._cleanupFns.push(fn);
	});

	/**
	 * Simulate Obsidian calling all registered cleanup functions (for testing
	 * onunload). Clears the registry after execution so tests can assert that
	 * no cleanup functions were left orphaned (length === 0 post-cleanup).
	 */
	_runCleanup(): void {
		const fns = this._cleanupFns.splice(0);
		for (const fn of fns) fn();
	}
}

// --- UI Components ---

export class Modal {
	app: App;
	contentEl: HTMLElement;
	constructor(app: App) {
		this.app = app;
		this.contentEl = augmentEl(document.createElement("div"));
	}
	open = vi.fn(() => {
		this.onOpen();
	});
	close = vi.fn(() => {
		this.onClose();
	});
	onOpen(): void {}
	onClose(): void {}
}

/**
 * Minimal FuzzySuggestModal stub — supports subclassing so tests can drive
 * the picker lifecycle. `open()` does NOT auto-select; tests choose by calling
 * the protected `_chooseItem(item)` helper or by triggering close() to abort.
 *
 * Subclasses must implement `getItems()`, `getItemText(item)`, `onChooseItem(item)`.
 * The base class wires `open()` → `onOpen()` and `close()` → `onClose()` via Modal.
 */
export class FuzzySuggestModal<T> extends Modal {
	private _placeholder?: string;

	setPlaceholder(text: string): this {
		this._placeholder = text;
		return this;
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	getItems(): T[] {
		return [];
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	getItemText(_item: T): string {
		return "";
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	onChooseItem(_item: T, _evt?: MouseEvent | KeyboardEvent): void {}

	/** Test helper — simulate the user picking an item, then closing. */
	_chooseItem(item: T): void {
		this.onChooseItem(item);
		this.close();
	}
}

export class Notice {
	static _instances: Notice[] = [];
	constructor(
		public message: string,
		public timeout?: number,
	) {
		Notice._instances.push(this);
	}
	static _reset(): void {
		Notice._instances.length = 0;
	}
}

export class Setting {
	settingEl = document.createElement("div");
	nameEl = document.createElement("div");
	descEl = augmentEl(document.createElement("div"));
	private _containerEl: HTMLElement;

	constructor(containerEl: HTMLElement) {
		this._containerEl = containerEl;
		this.settingEl.appendChild(this.nameEl);
		this.settingEl.appendChild(this.descEl);
		this._containerEl.appendChild(this.settingEl);
	}

	setName = vi.fn((name: string) => {
		this.nameEl.textContent = name;
		this.settingEl.setAttribute("data-setting-name", name);
		return this;
	});
	setDesc = vi.fn((desc: string) => {
		this.descEl.textContent = desc;
		return this;
	});
	setHeading = vi.fn(() => {
		this.settingEl.classList.add("setting-heading");
		return this;
	});
	addText = vi.fn((cb: (text: TextComponent) => void) => {
		const text = new TextComponent();
		this.settingEl.appendChild(text.inputEl);
		cb(text);
		return this;
	});
	addToggle = vi.fn((cb: (toggle: ToggleComponent) => void) => {
		const toggle = new ToggleComponent();
		this.settingEl.appendChild(toggle.toggleEl);
		cb(toggle);
		return this;
	});
	addDropdown = vi.fn((cb: (dropdown: DropdownComponent) => void) => {
		const dropdown = new DropdownComponent();
		this.settingEl.appendChild(dropdown.selectEl);
		cb(dropdown);
		return this;
	});
	addButton = vi.fn((cb: (button: ButtonComponent) => void) => {
		const button = new ButtonComponent();
		this.settingEl.appendChild(button.buttonEl);
		cb(button);
		return this;
	});
}

// Extend HTMLElement with Obsidian-specific DOM helpers used by setting tabs.
function augmentEl(el: HTMLElement): HTMLElement {
	const any = el as unknown as Record<string, unknown>;

	any["createEl"] = (
		childTag: string,
		opts?: {
			text?: string;
			cls?: string;
			type?: string;
			placeholder?: string;
			value?: string;
			href?: string;
			attr?: Record<string, string>;
			title?: string;
		},
	): HTMLElement => {
		const child = augmentEl(document.createElement(childTag));
		if (opts?.text) child.textContent = opts.text;
		if (opts?.cls) child.className = opts.cls;
		if (opts?.type) (child as HTMLInputElement).type = opts.type;
		if (opts?.placeholder)
			(child as HTMLInputElement).placeholder = opts.placeholder;
		if (opts?.value) (child as HTMLInputElement).value = opts.value;
		if (opts?.href) (child as HTMLAnchorElement).href = opts.href;
		if (opts?.title) child.title = opts.title;
		if (opts?.attr) {
			for (const [k, v] of Object.entries(opts.attr)) child.setAttribute(k, v);
		}
		el.appendChild(child);
		return child;
	};

	any["createDiv"] = (opts?: { cls?: string; text?: string }): HTMLElement => {
		const div = augmentEl(document.createElement("div"));
		if (opts?.cls) div.className = opts.cls;
		if (opts?.text) div.textContent = opts.text;
		el.appendChild(div);
		return div;
	};

	any["createSpan"] = (opts?: { cls?: string; text?: string }): HTMLElement => {
		const span = augmentEl(document.createElement("span"));
		if (opts?.cls) span.className = opts.cls;
		if (opts?.text) span.textContent = opts.text;
		el.appendChild(span);
		return span;
	};

	any["empty"] = (): void => {
		while (el.firstChild) el.removeChild(el.firstChild);
	};

	any["addClass"] = (...classes: string[]): void => {
		el.classList.add(...classes);
	};

	any["removeClass"] = (...classes: string[]): void => {
		el.classList.remove(...classes);
	};

	any["toggleClass"] = (cls: string, force?: boolean): void => {
		el.classList.toggle(cls, force);
	};

	return el;
}

function makeObsidianEl(tag = "div"): HTMLElement {
	return augmentEl(document.createElement(tag));
}

export class PluginSettingTab {
	app: App;
	plugin: Plugin;
	containerEl = makeObsidianEl("div");
	constructor(app: App, plugin: Plugin) {
		this.app = app;
		this.plugin = plugin;
	}
	display() {}
	hide() {}
}

// --- UI Primitives ---

/**
 * TextComponent — exposes `inputEl` so tests can set value and fire events
 * directly. Bound via `addText(cb => cb.onChange(...))` in production code.
 */
class TextComponent {
	inputEl: HTMLInputElement;
	_onChange?: (value: string) => void;

	constructor() {
		this.inputEl = document.createElement("input");
		this.inputEl.type = "text";
	}

	setValue = vi.fn((v: string) => {
		this.inputEl.value = v;
		return this;
	});
	setPlaceholder = vi.fn((p: string) => {
		this.inputEl.placeholder = p;
		return this;
	});
	onChange = vi.fn((cb: (value: string) => void) => {
		this._onChange = cb;
		this.inputEl.addEventListener("input", () => cb(this.inputEl.value));
		return this;
	});
}

/** ToggleComponent — exposes `toggleEl` so tests can click to flip state. */
class ToggleComponent {
	toggleEl: HTMLElement;
	_value = false;
	_onChange?: (value: boolean) => void;

	constructor() {
		this.toggleEl = document.createElement("div");
		this.toggleEl.setAttribute("role", "switch");
		this.toggleEl.addEventListener("click", () => {
			this._value = !this._value;
			this.toggleEl.setAttribute("aria-checked", String(this._value));
			this._onChange?.(this._value);
		});
	}

	setValue = vi.fn((v: boolean) => {
		this._value = v;
		this.toggleEl.setAttribute("aria-checked", String(v));
		return this;
	});
	onChange = vi.fn((cb: (value: boolean) => void) => {
		this._onChange = cb;
		return this;
	});
}

/** ButtonComponent — exposes `buttonEl` so tests can dispatch real clicks. */
class ButtonComponent {
	buttonEl: HTMLButtonElement;
	_onClick?: () => void;

	constructor() {
		this.buttonEl = document.createElement("button");
		this.buttonEl.addEventListener("click", () => this._onClick?.());
	}

	setButtonText = vi.fn((text: string) => {
		this.buttonEl.textContent = text;
		return this;
	});
	setCta = vi.fn(() => {
		this.buttonEl.classList.add("mod-cta");
		return this;
	});
	setWarning = vi.fn(() => {
		this.buttonEl.classList.add("mod-warning");
		return this;
	});
	// Obsidian 1.13+ replacement for setWarning(); same mod-warning styling.
	setDestructive = vi.fn(() => {
		this.buttonEl.classList.add("mod-warning");
		return this;
	});
	setIcon = vi.fn(() => this);
	setTooltip = vi.fn((text: string) => {
		this.buttonEl.setAttribute("aria-label", text);
		return this;
	});
	onClick = vi.fn((cb: () => void) => {
		this._onClick = cb;
		return this;
	});
}

/**
 * DropdownComponent — exposes `selectEl` (an HTMLSelectElement) so tests can
 * set the value and dispatch a change event.
 */
class DropdownComponent {
	selectEl: HTMLSelectElement;
	_onChange?: (value: string) => void;

	constructor() {
		this.selectEl = document.createElement("select");
		this.selectEl.addEventListener("change", () => {
			this._onChange?.(this.selectEl.value);
		});
	}

	addOption = vi.fn((value: string, display: string) => {
		const opt = document.createElement("option");
		opt.value = value;
		opt.textContent = display;
		this.selectEl.appendChild(opt);
		return this;
	});
	setValue = vi.fn((v: string) => {
		this.selectEl.value = v;
		return this;
	});
	onChange = vi.fn((cb: (value: string) => void) => {
		this._onChange = cb;
		return this;
	});
}

// --- Views ---

/** Minimal stub — tests construct plain objects shaped like WorkspaceLeaf. */
export class WorkspaceLeaf {
	view = {
		getViewType: vi.fn(() => "markdown"),
		file: null as TFile | null,
	};
}

export class MarkdownView {
	editor = {
		replaceSelection: vi.fn(),
		getValue: vi.fn(() => ""),
		setValue: vi.fn(),
		getSelection: vi.fn(() => ""),
	};
	file: TFile | null = null;
	data = "";
	getViewData = vi.fn((): string => this.data);
	save = vi.fn(async (): Promise<void> => {});
}

export class Editor {
	replaceSelection = vi.fn();
	getValue = vi.fn(() => "");
	setValue = vi.fn();
	getSelection = vi.fn(() => "");
}

// --- File System ---

export class TFile {
	path = "test.md";
	name = "test.md";
	basename = "test";
	extension = "md";
	vault = {};
	parent: TFolder | null = null;
	stat = { ctime: 1000, mtime: 2000, size: 100 };
}

export class TFolder {
	path = "test-folder";
	name = "test-folder";
	children: (TFile | TFolder)[] = [];
}

// --- Events ---

export class Events {
	on = vi.fn();
	off = vi.fn();
	trigger = vi.fn();
}

// --- Utilities ---

// Mirrors Obsidian's runtime normalizePath:
//   - backslashes → forward slashes
//   - collapses "//+" to "/"
//   - strips leading and trailing slashes (except for the root "/")
//   - NFC-normalizes
// The leading-slash strip is the part most commonly forgotten — Obsidian's
// normalizePath assumes vault-relative input and turns "/Foo" into "Foo".
// Code that joins an absolute base path before calling normalizePath will
// silently lose the leading slash. Tests must reproduce this to catch it.
export function normalizePath(path: string): string {
	let p = path.replace(/\\/g, "/").replace(/\/+/g, "/").normalize("NFC");
	if (p === "/") return "/";
	if (p.startsWith("/")) p = p.slice(1);
	if (p.endsWith("/")) p = p.slice(0, -1);
	return p;
}

export const getAllTags = vi.fn(
	(_cache: CachedMetadata): string[] | null => null,
);

// --- Factories ---

export function createMockTFile(overrides?: Partial<{
	path: string;
	name: string;
	basename: string;
	extension: string;
	stat: Partial<{ ctime: number; mtime: number; size: number }>;
}>): TFile {
	const file = new TFile();
	if (overrides?.path !== undefined) file.path = overrides.path;
	if (overrides?.name !== undefined) file.name = overrides.name;
	if (overrides?.basename !== undefined) file.basename = overrides.basename;
	if (overrides?.extension !== undefined) file.extension = overrides.extension;
	if (overrides?.stat) {
		file.stat = {
			ctime: overrides.stat.ctime ?? 1000,
			mtime: overrides.stat.mtime ?? 2000,
			size: overrides.stat.size ?? 100,
		};
	}
	return file;
}

export function createMockCachedMetadata(overrides?: Partial<{
	tags: TagCache[];
	frontmatter: Record<string, unknown>;
}>): CachedMetadata {
	return {
		tags: overrides?.tags ?? [],
		frontmatter: overrides?.frontmatter ?? {},
	};
}
