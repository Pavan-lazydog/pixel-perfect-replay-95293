export const feedbackLabels = [
  "Didn't understand",
  "Explain more",
  "Understood",
  "Repeat",
] as const;
export const responseColors = ["red", "yellow", "green", "blue"] as const;
export type Session = {
  id: string;
  title: string;
  code: string; // Legacy report reference only.
  source?: string;
  status: string;
  mode: string;
  participated: number;
  total_responses: number;
  joined: number;
  feedback: number[];
  created_at: string;
  ended_at: string | null;
};
export type Question = {
  id: string;
  question: string;
  options: string[];
  correct: number;
  state: string;
  distribution: number[];
  position: number;
  unanswered?: number;
};
export type Round = {
  id?: string;
  position: number;
  started_at: string;
  closes_at: string;
  feedback: number[];
  total_responses: number;
  participated: number;
};
export type Report = {
  id: string;
  title: string;
  created_at: string;
  report: { session: Session; questions: Question[]; rounds?: Round[] };
};
export const ROUND_DISPLAY_MS = 30_000;
/** open: voting window running; showing: report visible for 30s after closing; hidden: cleared from the live view (still kept for the period). */
export function roundPhase(round: Pick<Round, "closes_at"> | undefined, now: number) {
  if (!round) return "hidden" as const;
  const closes = new Date(round.closes_at).getTime();
  if (now < closes) return "open" as const;
  if (now < closes + ROUND_DISPLAY_MS) return "showing" as const;
  return "hidden" as const;
}
/** Whole seconds until a closed round's report clears from the live view; 0 once cleared or while voting. */
export function reportClearsIn(round: Pick<Round, "closes_at"> | undefined, now: number) {
  if (roundPhase(round, now) !== "showing" || !round) return 0;
  return Math.ceil((new Date(round.closes_at).getTime() + ROUND_DISPLAY_MS - now) / 1000);
}
export function percentage(value: number, total: number) {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}
export function unanswered(joined: number, distribution: number[]) {
  return Math.max(0, joined - distribution.reduce((a, b) => a + b, 0));
}
export function canAnswer(status: string, mode: string, questionState?: string) {
  return status === "active" && (mode === "understanding" || questionState === "open");
}
