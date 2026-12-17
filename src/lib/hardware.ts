import { z } from "zod";
export const deviceIdSchema = z.string().regex(/^[A-Za-z0-9_-]{3,64}$/);
// A press names the exact class and the exact round or question it was made for; the server never substitutes a newer one.
export const hardwarePressSchema = z
  .object({
    device_id: deviceIdSchema,
    event_id: z.string().uuid(),
    colour: z.enum(["red", "yellow", "green", "blue"]),
    session_id: z.string().uuid(),
    round_id: z.string().uuid().nullable(),
    question_id: z.string().uuid().nullable(),
  })
  .strict()
  .refine((v) => (v.round_id === null) !== (v.question_id === null), {
    message: "Exactly one of round_id and question_id must be set",
  });
export function colourChoice(colour: "red" | "yellow" | "green" | "blue") {
  return { red: 0, yellow: 1, green: 2, blue: 3 }[colour];
}
export async function credentialHash(token: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
