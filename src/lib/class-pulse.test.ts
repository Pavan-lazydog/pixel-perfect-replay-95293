import { describe, it, expect } from "vitest";
import { percentage, unanswered, canAnswer, roundPhase, reportClearsIn } from "./class-pulse";
describe("classroom rules", () => {
  it("rejects understanding responses after class ended", () =>
    expect(canAnswer("ended", "understanding")).toBe(false));
  it("allows quiz answers only in the answering window", () => {
    expect(canAnswer("active", "quiz", "open")).toBe(true);
    expect(canAnswer("active", "quiz", "closed")).toBe(false);
    expect(canAnswer("active", "quiz", "revealed")).toBe(false);
  });
  it("counts students without a final quiz answer as unanswered", () =>
    expect(unanswered(5, [1, 1, 1, 1])).toBe(1));
  it("computes correct-answer percentage", () => expect(percentage(3, 5)).toBe(60));
  it("shows a round report for 30 seconds after voting closes, then clears it", () => {
    const closes = Date.parse("2026-01-01T10:00:10Z");
    const round = { closes_at: new Date(closes).toISOString() };
    expect(roundPhase(round, closes - 1)).toBe("open");
    expect(reportClearsIn(round, closes - 1)).toBe(0);
    expect(reportClearsIn(round, closes)).toBe(30);
    expect(reportClearsIn(round, closes + 8_000)).toBe(22);
    expect(roundPhase(round, closes + 29_999)).toBe("showing");
    expect(roundPhase(round, closes + 30_000)).toBe("hidden");
    expect(reportClearsIn(round, closes + 30_000)).toBe(0);
  });
});
