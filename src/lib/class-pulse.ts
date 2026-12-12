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
  code: string;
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
export type Report = {
  id: string;
  title: string;
  created_at: string;
  report: { session: Session; questions: Question[] };
};
export type StudentState = {
  code: string;
  title: string;
  status: string;
  mode: string;
  participant: string;
  question: {
    id: string;
    question: string;
    options: string[];
    state: string;
    correct: number | null;
    answer: number | null;
  } | null;
};
export function percentage(value: number, total: number) {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}
export function unanswered(joined: number, distribution: number[]) {
  return Math.max(0, joined - distribution.reduce((a, b) => a + b, 0));
}
export function canAnswer(status: string, mode: string, questionState?: string) {
  return status === "active" && (mode === "understanding" || questionState === "open");
}
