import { createFileRoute } from "@tanstack/react-router";
import { StudentClassroom } from "@/components/student-classroom";
export const Route = createFileRoute("/join")({
  head: () => ({
    meta: [
      { title: "Join Your Classroom — CLASS PULSE" },
      {
        name: "description",
        content:
          "Join your teacher’s CLASS PULSE session anonymously. Share understanding feedback and answer live quizzes without a name or email.",
      },
      { property: "og:title", content: "Join Your Classroom — CLASS PULSE" },
      {
        property: "og:description",
        content: "Feedback Without Fear of Judgement. Join a live class with your session code.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StudentClassroom,
});
