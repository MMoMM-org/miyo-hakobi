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

const MS_PER_SEC = 1000;
const BYTES_PER_MB = 1024 * 1024;

const NOT_A_POSITIVE_INTEGER = "Enter a whole number greater than 0.";

// Accepts a positive safe integer whose stored (scaled) value also stays a safe integer.
const positiveIntegerScaled =
	(multiplier: number) =>
	(v: number): string | undefined =>
		Number.isSafeInteger(v) && v > 0 && Number.isSafeInteger(v * multiplier)
			? undefined
			: NOT_A_POSITIVE_INTEGER;

const positiveInteger = positiveIntegerScaled(1);

export const CONTROL_KEYS = {
	perFileTimeoutSec: {
		kind: "number",
		toDisplay: (gs) => gs.perFileTimeoutMs / MS_PER_SEC,
		fromDisplay: (gs, v) => ({ ...gs, perFileTimeoutMs: v * MS_PER_SEC }),
		validate: positiveIntegerScaled(MS_PER_SEC),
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
		validate: positiveIntegerScaled(BYTES_PER_MB),
	},
	stabilityCheckSec: {
		kind: "number",
		toDisplay: (gs) => gs.stabilityCheckMs / MS_PER_SEC,
		fromDisplay: (gs, v) => ({ ...gs, stabilityCheckMs: v * MS_PER_SEC }),
		validate: positiveIntegerScaled(MS_PER_SEC),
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
