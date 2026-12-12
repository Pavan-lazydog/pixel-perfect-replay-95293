import { it, expect } from "vitest";
import { colourChoice, hardwarePressSchema } from "./hardware";
it("maps physical red to did not understand and quiz A", () => expect(colourChoice("red")).toBe(0));
it("maps physical yellow to explain more and quiz B", () => expect(colourChoice("yellow")).toBe(1));
it("maps physical green to understood and quiz C", () => expect(colourChoice("green")).toBe(2));
it("maps physical blue to repeat and quiz D", () => expect(colourChoice("blue")).toBe(3));
it("accepts a physical event without a session code", () =>
  expect(
    hardwarePressSchema.safeParse({
      device_id: "ESP32-001",
      event_id: "12345678-1234-4234-8234-123456789abc",
      colour: "green",
    }).success,
  ).toBe(true));
it("rejects student joining parameters", () =>
  expect(
    hardwarePressSchema.safeParse({
      device_id: "ESP32-001",
      event_id: "12345678-1234-4234-8234-123456789abc",
      colour: "green",
      code: "ABC123",
    }).success,
  ).toBe(false));
