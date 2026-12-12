import { createFileRoute } from "@tanstack/react-router";
import { TeacherDashboard } from "@/components/teacher-dashboard";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CLASS PULSE — Live Classroom Dashboard" },
      {
        name: "description",
        content:
          "Teacher controls for physical four-button classroom units, live understanding statistics and interactive quizzes. Feedback Without Fear of Judgement.",
      },
      { property: "og:title", content: "CLASS PULSE — Live Classroom Dashboard" },
      {
        property: "og:description",
        content: "Teacher-only monitoring for anonymous physical-button feedback and quizzes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  validateSearch: (
    search: Record<string, unknown>,
  ): { error?: string; error_description?: string } => ({
    error: typeof search["error"] === "string" ? search["error"] : "",
    error_description:
      typeof search["error_description"] === "string" ? search["error_description"] : "",
  }),
  component: Index,
});
function Index() {
  const search = Route.useSearch();
  return (
    <>
      {search.error && (
        <div role="alert" className="error-text px-6">
          Sign-in did not complete. {search.error_description} Please try signing in again.
        </div>
      )}
      <TeacherDashboard />
    </>
  );
}
