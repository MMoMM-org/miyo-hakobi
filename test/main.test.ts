// main.test.ts — lifecycle integration tests for HakobiPlugin (T3.11).
//
// WHY this file exists:
// Verifies that HakobiPlugin wires every Phase 1-3 module correctly in its
// onload/onunload lifecycle: construction order, Obsidian surface calls (addCommand x6,
// addStatusBarItem, addSettingTab), scheduler start/stop, timer cleanup, and
// manifest identity invariants.
//
// Approach: instantiate HakobiPlugin against the lightweight obsidian mock. Use
// vi.spyOn(Scheduler.prototype, 'start') and 'stop' to assert the scheduler is
// started on load and stopped on unload. Use the plugin mock's tracking
// (addStatusBarItem, addCommand, addSettingTab, _runCleanup) for structural assertions.

import { describe, it, expect, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";

// ── Import mocked Obsidian deps (hoisted before the plugin) ──────────────────
import { App, Plugin, addIcon } from "obsidian";

// ── Module under test ────────────────────────────────────────────────────────
// We do NOT mock the real Phase 1-3 implementations; the obsidian mock and jsdom
// are sufficient for structural assertions.

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal App mock with getBasePath and getFullPath seams. */
function makeApp(): App {
  const app = new App();
  // DeviceStore adapter uses app.vault.adapter.read/write/exists
  // (already present on the mock). Add getFullPath so AuditLog's
  // getAuditDir factory can resolve a real FS path.
  (app.vault.adapter as Record<string, unknown>)["getFullPath"] = vi.fn(
    (rel: string) => `/tmp/hakobi-test-vault/.obsidian/plugins/miyo-hakobi/${rel}`,
  );
  return app;
}

/** Instantiate HakobiPlugin against the App mock and stamp the manifest. */
async function makePlugin() {
  // Lazy import so spies can be set up before construction
  const { default: HakobiPlugin } = await import("../src/main");
  const app = makeApp();
  const plugin = new HakobiPlugin(app) as HakobiPlugin & Plugin;

  // Stamp a realistic manifest (Plugin mock only has id + name + version fields)
  Object.assign(plugin.manifest, {
    id: "miyo-hakobi",
    name: "MiYo Hakobi",
    version: "0.0.0",
    description: "Scheduled file ferry",
    author: "Marcus Breiden <marcus@mmomm.org>",
    authorUrl: "https://www.mmomm.org",
    dir: ".obsidian/plugins/miyo-hakobi",
  });

  return plugin;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("HakobiPlugin", () => {

  // T3.11-1: class identity
  it("is an instance of Plugin (obsidian Plugin base class)", async () => {
    const plugin = await makePlugin();
    expect(plugin).toBeInstanceOf(Plugin);
  });

  // T3.11-2: addSettingTab called once with a HakobiSettingsTab instance
  it("calls addSettingTab exactly once with a HakobiSettingsTab after onload()", async () => {
    const { HakobiSettingsTab } = await import("../src/settings/SettingsTab");
    const plugin = await makePlugin();
    await plugin.onload();
    expect(plugin.addSettingTab).toHaveBeenCalledTimes(1);
    const [tab] = (plugin.addSettingTab as ReturnType<typeof vi.fn>).mock.calls[0] as [unknown];
    expect(tab).toBeInstanceOf(HakobiSettingsTab);
  });

  // T3.2: icon registered before the tab is added
  it("registers the Hakobi icon before addSettingTab", async () => {
    const { HAKOBI_ICON_ID } = await import("../src/settings/icon");
    vi.mocked(addIcon).mockClear();
    const plugin = await makePlugin();
    await plugin.onload();
    const iconCall = vi.mocked(addIcon).mock.calls.findIndex((c) => c[0] === HAKOBI_ICON_ID);
    expect(iconCall).toBeGreaterThanOrEqual(0);
    const iconOrder = vi.mocked(addIcon).mock.invocationCallOrder[iconCall] ?? Infinity;
    const tabOrder = (plugin.addSettingTab as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0] ?? -1;
    expect(iconOrder).toBeLessThan(tabOrder);
  });

  // T3.2: getSettingDefinitions runs inside addSettingTab, so the model must be loaded first
  it("awaits SettingsModel.load() before addSettingTab", async () => {
    const { SettingsModel } = await import("../src/settings/SettingsModel");
    const orig = SettingsModel.prototype.load;
    let loaded = false;
    const loadSpy = vi.spyOn(SettingsModel.prototype, "load").mockImplementation(async function (this: InstanceType<typeof SettingsModel>) {
      await new Promise((r) => setTimeout(r, 0));
      await orig.call(this);
      loaded = true;
    });
    const plugin = await makePlugin();
    let loadedAtAdd: boolean | undefined;
    (plugin.addSettingTab as ReturnType<typeof vi.fn>).mockImplementation(() => {
      loadedAtAdd = loaded;
    });
    await plugin.onload();
    expect(loadSpy).toHaveBeenCalledTimes(1);
    expect(loadedAtAdd).toBe(true);
    loadSpy.mockRestore();
  });

  // A failing snapshot read must not abort plugin load
  it("logs and continues when SettingsModel.load() rejects", async () => {
    const { SettingsModel } = await import("../src/settings/SettingsModel");
    const loadSpy = vi.spyOn(SettingsModel.prototype, "load").mockRejectedValue(new Error("device.json unreadable"));
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const plugin = await makePlugin();
      await expect(plugin.onload()).resolves.toBeUndefined();
      expect(plugin.addSettingTab).toHaveBeenCalledTimes(1);
      expect(errSpy.mock.calls.some((c) => c.some((a) => a instanceof Error && a.message === "device.json unreadable"))).toBe(true);
    } finally {
      loadSpy.mockRestore();
      errSpy.mockRestore();
    }
  });

  // T3.2: setControlValue goes through main's save wrapper
  it("tab.setControlValue updates globalSettings, persists, and triggers the rotation check", async () => {
    const { Rotation } = await import("../src/audit/Rotation");
    const plugin = await makePlugin();
    await plugin.onload();
    const rotateSpy = vi.spyOn(Rotation.prototype, "checkAndRotate").mockResolvedValue(undefined as never);
    const [tab] = (plugin.addSettingTab as ReturnType<typeof vi.fn>).mock.calls[0] as [
      { setControlValue(k: string, v: unknown): Promise<void>; getControlValue(k: string): unknown },
    ];
    (plugin.saveData as ReturnType<typeof vi.fn>).mockClear();

    await tab.setControlValue("auditRetentionDays", 7);

    const gs = (plugin as unknown as { globalSettings: { auditRetentionDays: number; auditMaxBytes: number } }).globalSettings;
    expect(gs.auditRetentionDays).toBe(7);
    expect(plugin.saveData).toHaveBeenCalledTimes(1);
    const saved = (plugin.saveData as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { globalSettings: { auditRetentionDays: number } };
    expect(saved.globalSettings.auditRetentionDays).toBe(7);
    expect(rotateSpy).toHaveBeenCalledWith({ maxBytes: gs.auditMaxBytes, retentionDays: 7 });
    expect(tab.getControlValue("auditRetentionDays")).toBe(7);
    rotateSpy.mockRestore();
  });

  // T3.2 / ADR-6: status-bar click opens the tab root without display()
  it("status-bar click calls setting.open() + openTabById('miyo-hakobi') and never display()", async () => {
    const plugin = await makePlugin();
    const setting = { open: vi.fn(), openTabById: vi.fn() };
    (plugin.app as unknown as Record<string, unknown>)["setting"] = setting;
    await plugin.onload();
    const [tab] = (plugin.addSettingTab as ReturnType<typeof vi.fn>).mock.calls[0] as [{ display(): void }];
    const displaySpy = vi.spyOn(tab, "display");
    const statusEl = (plugin.addStatusBarItem as ReturnType<typeof vi.fn>).mock.results[0]?.value as HTMLElement;

    statusEl.click();

    expect(setting.open).toHaveBeenCalledTimes(1);
    expect(setting.openTabById).toHaveBeenCalledWith("miyo-hakobi");
    expect(setting.open.mock.invocationCallOrder[0]).toBeLessThan(setting.openTabById.mock.invocationCallOrder[0] ?? 0);
    expect(displaySpy).not.toHaveBeenCalled();
  });

  it("status-bar click is a no-op when app.setting is absent", async () => {
    const plugin = await makePlugin();
    await plugin.onload();
    const statusEl = (plugin.addStatusBarItem as ReturnType<typeof vi.fn>).mock.results[0]?.value as HTMLElement;
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent): void => {
      errors.push(e.error);
    };
    window.addEventListener("error", onError);
    try {
      expect(() => statusEl.click()).not.toThrow();
    } finally {
      window.removeEventListener("error", onError);
    }
    expect(errors).toEqual([]);
  });

  // T3.11-3: addStatusBarItem called at least once
  it("calls addStatusBarItem at least once after onload()", async () => {
    const plugin = await makePlugin();
    await plugin.onload();
    expect(plugin.addStatusBarItem).toHaveBeenCalledTimes(1);
  });

  // T3.11-4: addCommand called exactly 6 times
  it("calls addCommand exactly 6 times after onload()", async () => {
    const plugin = await makePlugin();
    await plugin.onload();
    expect(plugin.addCommand).toHaveBeenCalledTimes(6);
  });

  // T3.11-5: scheduler.start() called
  it("calls Scheduler.start() during onload()", async () => {
    const { Scheduler } = await import("../src/scheduler/Scheduler");
    const startSpy = vi.spyOn(Scheduler.prototype, "start").mockResolvedValue(undefined);
    const plugin = await makePlugin();
    await plugin.onload();
    expect(startSpy).toHaveBeenCalledTimes(1);
    startSpy.mockRestore();
  });

  // T3.11-6: scheduler.stop() called on unload
  it("calls Scheduler.stop() during onunload()", async () => {
    const { Scheduler } = await import("../src/scheduler/Scheduler");
    vi.spyOn(Scheduler.prototype, "start").mockResolvedValue(undefined);
    const stopSpy = vi.spyOn(Scheduler.prototype, "stop").mockImplementation(() => {});
    const plugin = await makePlugin();
    await plugin.onload();
    plugin.onunload();
    expect(stopSpy).toHaveBeenCalledTimes(1);
    stopSpy.mockRestore();
  });

  // T3.11-7: no leaked timers after onload + _runCleanup
  it("has no active intervals after _runCleanup() (no timer leaks)", async () => {
    vi.useFakeTimers();
    try {
      const { Scheduler } = await import("../src/scheduler/Scheduler");
      // Allow start to run but not actually schedule real timers
      vi.spyOn(Scheduler.prototype, "start").mockResolvedValue(undefined);

      const plugin = await makePlugin();
      await plugin.onload();
      plugin.onunload();
      plugin._runCleanup();

      // Drain any pending NodeFs I/O timeouts (best-effort rotation check
      // fired from onload via `.catch(() => undefined)` — not a leak, just
      // an in-flight async operation). After draining, the count must be 0.
      await vi.runAllTimersAsync();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  // T3.11-7b: no leaked cleanup fns (DOM listeners / intervals / events) after _runCleanup
  //
  // The Plugin mock's register() and registerInterval() both enqueue into
  // _cleanupFns. _runCleanup() splices the list (runs all fns and clears it)
  // so any non-zero residual would mean something registered a cleanup that
  // never ran — a DOM-listener or interval leak. Asserting length === 0
  // is the canonical "no orphaned listeners" check for this mock.
  it("_runCleanup() leaves no orphaned cleanup functions (no DOM-listener / interval leaks)", async () => {
    const { Scheduler } = await import("../src/scheduler/Scheduler");
    vi.spyOn(Scheduler.prototype, "start").mockResolvedValue(undefined);
    vi.spyOn(Scheduler.prototype, "stop").mockImplementation(() => {});

    const plugin = await makePlugin();
    await plugin.onload();
    plugin.onunload();
    plugin._runCleanup();

    // After _runCleanup(), the registry must be empty — every registered
    // cleanup fn was executed and removed.
    expect(plugin._cleanupFns).toHaveLength(0);

    vi.restoreAllMocks();
  });

  // T3.11-8: manifest identity invariants
  it("manifest.json preserves id=miyo-hakobi and isDesktopOnly=true", () => {
    const manifestPath = path.resolve(__dirname, "../manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as {
      id: string;
      isDesktopOnly: boolean;
    };
    expect(manifest.id).toBe("miyo-hakobi");
    expect(manifest.isDesktopOnly).toBe(true);
  });

  // T3.11 — SettingsTab alias removed: the named export 'SettingsTab' must NOT exist
  it("SettingsTab.ts no longer exports the backward-compat SettingsTab alias", async () => {
    const settingsTabModule = await import("../src/settings/SettingsTab");
    // The 'SettingsTab' alias should be gone; only HakobiSettingsTab remains
    expect((settingsTabModule as Record<string, unknown>)["SettingsTab"]).toBeUndefined();
  });

  // T3.11 — types/index.ts no longer exports PluginSettings/DEFAULT_SETTINGS
  it("types/index.ts no longer exports legacy PluginSettings or DEFAULT_SETTINGS", async () => {
    const typesModule = await import("../src/types/index");
    expect((typesModule as Record<string, unknown>)["DEFAULT_SETTINGS"]).toBeUndefined();
    // PluginSettings is a type-only export so it won't appear at runtime — this is correct
  });
});
