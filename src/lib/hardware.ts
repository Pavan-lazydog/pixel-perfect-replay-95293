import { z } from "zod";
export const deviceIdSchema = z.string().regex(/^[A-Za-z0-9_-]{3,64}$/);
export const hardwarePressSchema = z
  .object({
    device_id: deviceIdSchema,
    event_id: z.string().uuid(),
    colour: z.enum(["red", "yellow", "green", "blue"]),
  })
  .strict();
export function colourChoice(colour: "red" | "yellow" | "green" | "blue") {
  return { red: 0, yellow: 1, green: 2, blue: 3 }[colour];
}
export async function credentialHash(token: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
