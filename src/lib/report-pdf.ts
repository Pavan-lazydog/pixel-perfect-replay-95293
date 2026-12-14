import { jsPDF } from "jspdf";
import { feedbackLabels, percentage, unanswered, type Report } from "./class-pulse";
export function downloadReport(report: Report) {
  const doc = new jsPDF();
  let y = 20;
  const line = (text: string, size = 11) => {
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(text, 170) as string[];
    for (const l of lines) {
      if (y > 275) {
        doc.addPage();
        y = 20;
      }
      doc.text(l, 20, y);
      y += 7;
    }
  };
  const { session: s, questions } = report.report;
  line("CLASS PULSE | Period Report", 20);
  line(s.title, 15);
  line(new Date(s.created_at).toLocaleString());
  line(`Session reference: ${s.id}`);
  line(`Students participated: ${s.participated} | Assigned units: ${s.joined}`);
  line(`Total accepted responses: ${s.total_responses}`);
  y += 5;
  line("Understanding", 15);
  const total = s.feedback.reduce((a, b) => a + b, 0);
  feedbackLabels.forEach((label, i) =>
    line(`${label}: ${s.feedback[i] ?? 0} (${percentage(s.feedback[i] ?? 0, total)}%)`),
  );
  y += 5;
  const rounds = report.report.rounds ?? [];
  line(`Understanding rounds | ${rounds.length}`, 15);
  rounds.forEach((r) => {
    const t = r.feedback.reduce((a, b) => a + b, 0);
    line(
      `Round ${r.position} (${new Date(r.started_at).toLocaleTimeString()}): ${feedbackLabels
        .map((l, i) => `${l} ${r.feedback[i] ?? 0} (${percentage(r.feedback[i] ?? 0, t)}%)`)
        .join(", ")} | Units responded: ${r.participated} | Responses: ${r.total_responses}`,
    );
  });
  y += 5;
  line(`Quiz | ${questions.length} questions`, 15);
  questions.forEach((q, i) => {
    line(`${i + 1}. ${q.question}`, 13);
    q.options.forEach((o, j) =>
      line(`${"ABCD"[j]}. ${o}: ${q.distribution[j] ?? 0}${j === q.correct ? " (correct)" : ""}`),
    );
    const answered = q.distribution.reduce((a, b) => a + b, 0);
    line(
      `Correct: ${percentage(q.distribution[q.correct] ?? 0, s.joined)}% of assigned units | Unanswered (NULL): ${q.unanswered ?? unanswered(s.joined, q.distribution)}`,
    );
    const max = Math.max(...q.distribution);
    line(
      `Most selected: ${
        answered
          ? q.distribution
              .map((n, j) => (n === max ? "ABCD"[j] : null))
              .filter(Boolean)
              .join(", ")
          : "None"
      }`,
    );
    y += 4;
  });
  doc.save(`class-pulse-${s.id}.pdf`);
}
