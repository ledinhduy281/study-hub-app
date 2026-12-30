import { describe, expect, it } from "vitest";
import {
  computeBurnRate,
  computeErrorBudgetRemainingPct,
  evaluateBurnAlert,
  evaluateReleaseGate,
} from "@/lib/sre";

describe("SRE Error Budget & Multi-Window Burn-Rate math", () => {
  it("computes remaining 30-day error budget accurately for 99.5% SLO", () => {
    expect(computeErrorBudgetRemainingPct(0, 0)).toBe(100);
    expect(computeErrorBudgetRemainingPct(1000, 0)).toBe(100);
    expect(computeErrorBudgetRemainingPct(1000, 2.5)).toBe(50);
    expect(computeErrorBudgetRemainingPct(1000, 5)).toBe(0);
    expect(computeErrorBudgetRemainingPct(1000, 20)).toBe(0);
  });

  it("classifies multi-window burn-rate alerts accurately", () => {
    const fastBurn = computeBurnRate(8, 100); // 8% / 0.5% = 16x
    expect(fastBurn).toBe(16);
    expect(evaluateBurnAlert(fastBurn, 1)).toBe("PAGE_CRITICAL");
    expect(evaluateBurnAlert(1, 6.2)).toBe("PAGE_URGENT");
    expect(evaluateBurnAlert(2.5, 0.5)).toBe("WARNING");
    expect(evaluateBurnAlert(0, 0)).toBe("OK");
  });

  it("gates releases cleanly when budget is exhausted", () => {
    expect(evaluateReleaseGate(45.5)).toBe("ALLOW_RELEASES");
    expect(evaluateReleaseGate(0)).toBe("FREEZE_FEATURE_RELEASES");
  });
});
