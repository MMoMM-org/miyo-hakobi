/**
 * Tests for computeRuleDecision — the rule-level audit outcome shared by
 * ImportRunner and ExportRunner (#23).
 */

import { describe, it, expect } from "vitest";
import { computeRuleDecision } from "../../src/runner/RunStats";

describe("computeRuleDecision", () => {
  it("returns rule-ok for a run without files", () => {
    expect(computeRuleDecision([])).toBe("rule-ok");
  });

  it("returns rule-ok when every file was written", () => {
    expect(computeRuleDecision(["ok", "ok"])).toBe("rule-ok");
  });

  it("returns rule-ok when every file was skipped", () => {
    expect(computeRuleDecision(["skipped", "skipped"])).toBe("rule-ok");
  });

  it("returns rule-ok for a mix of written and skipped files", () => {
    expect(computeRuleDecision(["ok", "skipped"])).toBe("rule-ok");
  });

  it("returns rule-partial when some files were written and some failed", () => {
    expect(computeRuleDecision(["ok", "error"])).toBe("rule-partial");
    expect(computeRuleDecision(["ok", "skipped", "rejected"])).toBe("rule-partial");
  });

  it("returns rule-failed when no file was written and at least one failed", () => {
    expect(computeRuleDecision(["error"])).toBe("rule-failed");
    expect(computeRuleDecision(["skipped", "rejected"])).toBe("rule-failed");
  });
});
