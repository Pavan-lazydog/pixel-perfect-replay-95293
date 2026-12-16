import { createFileRoute } from "@tanstack/react-router";
import { hardwarePressSchema, colourChoice, credentialHash } from "@/lib/hardware";
export const Route = createFileRoute("/api/public/hardware")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const response = (body: unknown, status: number) =>
          Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
        const auth = request.headers.get("authorization");
        if (!auth?.startsWith("Bearer ") || auth.length > 200)
          return response({ error: "Device credentials required" }, 401);
        if (!request.headers.get("content-type")?.includes("application/json"))
          return response({ error: "JSON required" }, 415);
        const raw = await request.text();
        if (raw.length > 1024) return response({ error: "Payload too large" }, 413);
        let body: unknown;
        try {
          body = JSON.parse(raw);
        } catch {
          return response({ error: "Invalid JSON" }, 400);
        }
        const parsed = hardwarePressSchema.safeParse(body);
        if (!parsed.success) return response({ error: "Invalid device event" }, 400);
        const hash = await credentialHash(auth.slice(7));
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.rpc("cp_hardware_press", {
          p_identifier: parsed.data.device_id,
          p_hash: hash,
          p_event: parsed.data.event_id,
          p_choice: colourChoice(parsed.data.colour),
        });
        if (error) {
          const known = [
            "Invalid device credentials",
            "No active hardware class",
            "Device not assigned to this class",
            "Answering is closed",
            "Already answered",
            "Event conflict",
          ];
          const message = known.find((m) => error.message.includes(m));
          return response(
            { error: message ?? "Unable to record event" },
            message === "Invalid device credentials" ? 401 : message ? 409 : 500,
          );
        }
        return response(data, 200);
      },
    },
  },
});
