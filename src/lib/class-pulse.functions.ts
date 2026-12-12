import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Session, Question, Report, StudentState } from "./class-pulse";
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
    return {
      sessions: (sessions ?? []) as Session[],
      reports: (reports ?? []) as unknown as Report[],
      questions: (questions ?? []) as Question[],
    };
  });
export const startClass = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ title: z.string().trim().min(1).max(120) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("classroom_sessions")
      .insert({ title: data.title, teacher_id: context.userId });
    if (error) throw new Error("Could not start the class. Please try again.");
    return { ok: true };
  });
export const controlClass = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      session: z.string().uuid(),
      action: z.enum(["understanding", "quiz", "question", "open", "closed", "revealed", "end"]),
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
export const studentAction = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      action: z.enum(["join", "read", "respond"]),
      code: z.string().trim().length(6),
      token: z.string().uuid(),
      choice: z.number().int().min(0).max(3).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data.token));
    const hash = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await supabaseAdmin.rpc("cp_student", {
      p_action: data.action,
      p_code: data.code,
      p_hash: hash,
      ...(data.choice === undefined ? {} : { p_choice: data.choice }),
    });
    if (error) throw new Error(error.message);
    return result as unknown as StudentState;
  });
