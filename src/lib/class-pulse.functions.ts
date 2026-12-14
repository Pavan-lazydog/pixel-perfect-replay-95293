import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Session, Question, Report, Round } from "./class-pulse";
export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: sessions, error } = await context.supabase
      .from("classroom_sessions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("Could not load your sessions.");
    const current = sessions?.find((s) => s.status === "active");
    const { data: reports } = await context.supabase
      .from("period_reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    const { data: questions } = current
      ? await context.supabase
          .from("quiz_questions")
          .select("*")
          .eq("session_id", current.id)
          .order("position", { ascending: true })
          .limit(100)
      : { data: [] };
    const { data: rounds } = current
      ? await context.supabase
          .from("understanding_rounds")
          .select("*")
          .eq("session_id", current.id)
          .order("position", { ascending: true })
          .limit(200)
      : { data: [] };
    const { data: devices, error: deviceError } = await context.supabase
      .from("hardware_devices")
      .select("id,device_identifier,enabled")
      .order("created_at", { ascending: false })
      .limit(100);
    if (deviceError) throw new Error("Could not load assigned button units.");
    return {
      devices: devices ?? [],
      sessions: (sessions ?? []) as Session[],
      reports: (reports ?? []) as unknown as Report[],
      questions: (questions ?? []) as Question[],
      rounds: (rounds ?? []) as Round[],
    };
  });
export const startClass = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ title: z.string().trim().min(1).max(120) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("cp_start_hardware", { p_title: data.title });
    if (error) throw new Error("Could not start the class. Please try again.");
    return { ok: true };
  });
export const controlClass = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      session: z.string().uuid(),
      action: z.enum(["understanding", "round", "quiz", "question", "open", "closed", "revealed", "end"]),
      payload: z
        .object({
          question: z.string().trim().min(1).max(1000),
          options: z.array(z.string().trim().min(1).max(300)).length(4),
          correct: z.number().int().min(0).max(3),
        })
        .optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("cp_control", {
      p_session: data.session,
      p_action: data.action,
      p_payload: data.payload ?? {},
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
