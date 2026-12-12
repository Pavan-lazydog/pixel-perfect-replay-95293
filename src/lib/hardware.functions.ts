import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { credentialHash } from "./hardware";
export const provisionDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ identifier: z.string().regex(/^[A-Za-z0-9_-]{3,64}$/) }))
  .handler(async ({ data, context }) => {
    const { data: active, error: readError } = await context.supabase
      .from("classroom_sessions")
      .select("id")
      .eq("status", "active")
      .limit(1);
    if (readError) throw new Error("Could not verify class status.");
    if (active?.length) throw new Error("End the class before assigning units.");
    const token = crypto.randomUUID() + crypto.randomUUID();
    const hash = await credentialHash(token);
    const { error } = await context.supabase.rpc("cp_register_hardware", {
      p_identifier: data.identifier,
      p_hash: hash,
    });
    if (error)
      throw new Error("This device identifier is already assigned or could not be registered.");
    return { identifier: data.identifier, token };
  });
