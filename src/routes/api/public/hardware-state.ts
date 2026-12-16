import { createFileRoute } from "@tanstack/react-router";
import { deviceIdSchema, credentialHash } from "@/lib/hardware";
// Read-only status for one authenticated button unit. Returns only that unit's own state.
export const Route = createFileRoute("/api/public/hardware-state")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const response = (body: unknown, status: number) =>
          Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
        const auth = request.headers.get("authorization");
        if (!auth?.startsWith("Bearer ") || auth.length > 200)
          return response({ error: "Device credentials required" }, 401);
        const parsed = deviceIdSchema.safeParse(new URL(request.url).searchParams.get("device_id"));
        if (!parsed.success) return response({ error: "Invalid device identifier" }, 400);
        const hash = await credentialHash(auth.slice(7));
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.rpc("cp_device_state", {
          p_identifier: parsed.data,
          p_hash: hash,
        });
        if (error) {
          const invalid = error.message.includes("Invalid device credentials");
          return response(
            { error: invalid ? "Invalid device credentials" : "Unable to read device state" },
            invalid ? 401 : 500,
          );
        }
        return response(data, 200);
      },
    },
  },
});
