import { describe, it, expect } from "vitest";
import { percentage, unanswered, canAnswer } from "./class-pulse";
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
});
