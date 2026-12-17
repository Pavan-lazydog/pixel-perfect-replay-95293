import { it, expect } from "vitest";
import { colourChoice, hardwarePressSchema } from "./hardware";
it("maps physical red to did not understand and quiz A", () => expect(colourChoice("red")).toBe(0));
it("maps physical yellow to explain more and quiz B", () => expect(colourChoice("yellow")).toBe(1));
it("maps physical green to understood and quiz C", () => expect(colourChoice("green")).toBe(2));
it("maps physical blue to repeat and quiz D", () => expect(colourChoice("blue")).toBe(3));
const S = "11111111-1111-4111-8111-111111111111";
const T = "22222222-2222-4222-8222-222222222222";
const press = (extra: Record<string, unknown>) =>
  hardwarePressSchema.safeParse({
    device_id: "ESP32-001",
    event_id: "12345678-1234-4234-8234-123456789abc",
    colour: "green",
    ...extra,
  }).success;
it("accepts an understanding press bound to its class and round", () =>
  expect(press({ session_id: S, round_id: T, question_id: null })).toBe(true));
it("accepts a quiz press bound to its class and question", () =>
  expect(press({ session_id: S, round_id: null, question_id: T })).toBe(true));
it("rejects a press without target IDs", () => expect(press({})).toBe(false));
it("rejects a press that omits the unused target instead of sending null", () =>
  expect(press({ session_id: S, round_id: T })).toBe(false));
it("rejects a press naming both a round and a question, or neither", () => {
  expect(press({ session_id: S, round_id: T, question_id: T })).toBe(false);
  expect(press({ session_id: S, round_id: null, question_id: null })).toBe(false);
});
it("rejects position numbers in place of target UUIDs", () =>
  expect(press({ session_id: S, round_id: 1, question_id: null })).toBe(false));
it("rejects student joining parameters", () =>
  expect(press({ session_id: S, round_id: T, question_id: null, code: "ABC123" })).toBe(false));
