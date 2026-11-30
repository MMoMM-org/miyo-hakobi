/**
 * Tests for the control key table (SDD ControlKey, T1.4).
 *
 * Covers:
 *  1. toDisplay of default GlobalSettings yields the values shown today
 *  2. fromDisplay writes canonical units (ms / bytes) and leaves other fields untouched
 *  3. validate accepts positive integers and rejects everything else with a message
 *  4. debugLogging is a toggle with no validator
 *  5. isControlKey narrows only the table's own keys
 */

import { describe, it, expect } from "vitest";
import {
	CONTROL_KEYS,
	isControlKey,
	type ControlKeyName,
} from "../../src/settings/controlValues";
import { DEFAULT_GLOBAL_SETTINGS } from "../../src/persistence/RuleStore";
import type { GlobalSettings } from "../../src/types/index";

const NUMERIC_KEYS = [
	"perFileTimeoutSec",
	"auditRetentionDays",
	"auditMaxMb",
	"stabilityCheckSec",
] as const;

describe("CONTROL_KEYS.toDisplay (defaults)", () => {
	it.each([
		["perFileTimeoutSec", 10],
		["auditRetentionDays", 90],
		["auditMaxMb", 10],
		["stabilityCheckSec", 2],
		["debugLogging", false],
	] as const)("%s shows %s", (key, expected) => {
		expect(CONTROL_KEYS[key].toDisplay(DEFAULT_GLOBAL_SETTINGS)).toBe(expected);
	});
});

describe("CONTROL_KEYS.fromDisplay", () => {
	const cases: ReadonlyArray<[Exclude<ControlKeyName, "debugLogging">, number, keyof GlobalSettings, number]> = [
		["perFileTimeoutSec", 30, "perFileTimeoutMs", 30000],
		["auditRetentionDays", 7, "auditRetentionDays", 7],
		["auditMaxMb", 5, "auditMaxBytes", 5 * 1024 * 1024],
		["stabilityCheckSec", 4, "stabilityCheckMs", 4000],
	];

	it.each(cases)(
		"%s writes %s as %s = %s and leaves other fields untouched",
		(key, display, field, canonical) => {
			const next = CONTROL_KEYS[key].fromDisplay(DEFAULT_GLOBAL_SETTINGS, display);
			expect(next[field]).toBe(canonical);
			for (const other of Object.keys(DEFAULT_GLOBAL_SETTINGS) as Array<keyof GlobalSettings>) {
				if (other !== field) {
					expect(next[other]).toBe(DEFAULT_GLOBAL_SETTINGS[other]);
				}
			}
		},
	);

	it("returns a new object and does not mutate the input", () => {
		const input: GlobalSettings = { ...DEFAULT_GLOBAL_SETTINGS };
		const next = CONTROL_KEYS.perFileTimeoutSec.fromDisplay(input, 20);
		expect(next).not.toBe(input);
		expect(input.perFileTimeoutMs).toBe(DEFAULT_GLOBAL_SETTINGS.perFileTimeoutMs);
	});

	it("debugLogging toggles the boolean and leaves numeric fields untouched", () => {
		const next = CONTROL_KEYS.debugLogging.fromDisplay(DEFAULT_GLOBAL_SETTINGS, true);
		expect(next.debugLogging).toBe(true);
		expect(next.perFileTimeoutMs).toBe(DEFAULT_GLOBAL_SETTINGS.perFileTimeoutMs);
		expect(next.auditRetentionDays).toBe(DEFAULT_GLOBAL_SETTINGS.auditRetentionDays);
		expect(next.auditMaxBytes).toBe(DEFAULT_GLOBAL_SETTINGS.auditMaxBytes);
		expect(next.stabilityCheckMs).toBe(DEFAULT_GLOBAL_SETTINGS.stabilityCheckMs);
	});
});

describe("CONTROL_KEYS.validate (numeric keys)", () => {
	it.each(NUMERIC_KEYS)("%s accepts 1 and 3600", (key) => {
		const control = CONTROL_KEYS[key];
		expect(control.validate(1)).toBeUndefined();
		expect(control.validate(3600)).toBeUndefined();
	});

	it.each(NUMERIC_KEYS)("%s rejects 0, -1, 1.5, NaN and Infinity with a message", (key) => {
		const control = CONTROL_KEYS[key];
		for (const bad of [0, -1, 1.5, NaN, Infinity]) {
			const message = control.validate(bad);
			expect(typeof message).toBe("string");
			expect(message).not.toBe("");
		}
	});
});

describe("CONTROL_KEYS.validate (scaled keys stay safe integers)", () => {
	it.each(["perFileTimeoutSec", "stabilityCheckSec", "auditMaxMb"] as const)(
		"%s rejects 1e308 and Number.MAX_SAFE_INTEGER",
		(key) => {
			const control = CONTROL_KEYS[key];
			expect(typeof control.validate(1e308)).toBe("string");
			expect(typeof control.validate(Number.MAX_SAFE_INTEGER)).toBe("string");
		},
	);

	it.each(["perFileTimeoutSec", "stabilityCheckSec", "auditMaxMb"] as const)(
		"%s still accepts 3600",
		(key) => {
			expect(CONTROL_KEYS[key].validate(3600)).toBeUndefined();
		},
	);

	it("auditRetentionDays accepts Number.MAX_SAFE_INTEGER (no scaling applied)", () => {
		expect(CONTROL_KEYS.auditRetentionDays.validate(Number.MAX_SAFE_INTEGER)).toBeUndefined();
	});
});

describe("CONTROL_KEYS.debugLogging", () => {
	it("is a toggle with no validator", () => {
		expect(CONTROL_KEYS.debugLogging.kind).toBe("toggle");
		expect(CONTROL_KEYS.debugLogging).not.toHaveProperty("validate");
	});
});

describe("isControlKey", () => {
	it.each([
		"perFileTimeoutSec",
		"auditRetentionDays",
		"auditMaxMb",
		"stabilityCheckSec",
		"debugLogging",
	])("accepts table key %s", (key) => {
		expect(isControlKey(key)).toBe(true);
	});

	it.each(["perFileTimeoutMs", "toString", "__proto__", ""])("rejects %j", (key) => {
		expect(isControlKey(key)).toBe(false);
	});
});
