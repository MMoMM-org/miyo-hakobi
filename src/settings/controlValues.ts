// Control key table for the settings tab (SDD ControlKey, spec 003 T1.4).
//
// WHY this module exists:
// The settings UI edits values in display units (seconds, MB) while GlobalSettings
// persists canonical units (ms, bytes). This table is the single place that maps
// each user-facing control to its conversion and validation, so the declarative
// settings tab and any future consumer share one definition instead of re-deriving
// the divisors inline.

import type { GlobalSettings } from "../types/index";

export type ControlKeyName =
	| "perFileTimeoutSec"
	| "auditRetentionDays"
	| "auditMaxMb"
	| "stabilityCheckSec"
	| "debugLogging";

export interface NumberControlKey {
	kind: "number";
	toDisplay: (gs: GlobalSettings) => number;
	fromDisplay: (gs: GlobalSettings, v: number) => GlobalSettings;
	validate: (v: number) => string | undefined;
}

export interface ToggleControlKey {
	kind: "toggle";
	toDisplay: (gs: GlobalSettings) => boolean;
	fromDisplay: (gs: GlobalSettings, v: boolean) => GlobalSettings;
}

export type ControlKey = NumberControlKey | ToggleControlKey;

const BYTES_PER_MB = 1024 * 1024;

const positiveInteger = (v: number): string | undefined =>
	Number.isInteger(v) && v > 0 ? undefined : "Enter a whole number greater than 0.";

export const CONTROL_KEYS = {
	perFileTimeoutSec: {
		kind: "number",
		toDisplay: (gs) => gs.perFileTimeoutMs / 1000,
		fromDisplay: (gs, v) => ({ ...gs, perFileTimeoutMs: v * 1000 }),
		validate: positiveInteger,
	},
	auditRetentionDays: {
		kind: "number",
		toDisplay: (gs) => gs.auditRetentionDays,
		fromDisplay: (gs, v) => ({ ...gs, auditRetentionDays: v }),
		validate: positiveInteger,
	},
	auditMaxMb: {
		kind: "number",
		toDisplay: (gs) => gs.auditMaxBytes / BYTES_PER_MB,
		fromDisplay: (gs, v) => ({ ...gs, auditMaxBytes: v * BYTES_PER_MB }),
		validate: positiveInteger,
	},
	stabilityCheckSec: {
		kind: "number",
		toDisplay: (gs) => gs.stabilityCheckMs / 1000,
		fromDisplay: (gs, v) => ({ ...gs, stabilityCheckMs: v * 1000 }),
		validate: positiveInteger,
	},
	debugLogging: {
		kind: "toggle",
		toDisplay: (gs) => gs.debugLogging,
		fromDisplay: (gs, v) => ({ ...gs, debugLogging: v }),
	},
} satisfies Record<ControlKeyName, ControlKey>;

export function isControlKey(key: string): key is ControlKeyName {
	return Object.prototype.hasOwnProperty.call(CONTROL_KEYS, key);
}
