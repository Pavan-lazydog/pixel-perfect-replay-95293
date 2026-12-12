import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ShieldCheck, Activity, Check, ArrowLeft, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { studentAction } from "@/lib/class-pulse.functions";
import { canAnswer, feedbackLabels, responseColors } from "@/lib/class-pulse";
import { Brand, responseIcons } from "./pulse-shared";
export function StudentClassroom() {
  const call = useServerFn(studentAction);
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let t = localStorage.getItem("class-pulse-device");
    if (!t) {
      t = crypto.randomUUID();
      localStorage.setItem("class-pulse-device", t);
    }
    setToken(t);
    const saved = sessionStorage.getItem("class-pulse-session");
    if (saved) {
      setCode(saved);
      setJoined(true);
    }
  }, []);
  const query = useQuery({
    queryKey: ["student", code, token],
    queryFn: () => call({ data: { action: "read", code, token } }),
    enabled: joined && !!token,
    refetchInterval: 1500,
    retry: false,
  });
  const state = query.data;
  const q = state?.question;
  const allowed = state ? canAnswer(state.status, state.mode, q?.state) : false;
  useEffect(() => {
    setLast(null);
    setMessage("");
  }, [q?.id, state?.mode]);
  async function join() {
    setBusy(true);
    setError("");
    try {
      const result = await call({
        data: { action: "join", code: code.trim().toUpperCase(), token },
      });
      setCode(result.code);
      qc.setQueryData(["student", result.code, token], result);
      sessionStorage.setItem("class-pulse-session", result.code);
      setJoined(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to join.");
    } finally {
      setBusy(false);
    }
  }
  async function respond(choice: number) {
    setBusy(true);
    setError("");
    try {
      const result = await call({ data: { action: "respond", code, token, choice } });
      qc.setQueryData(["student", code, token], result);
      setLast(choice);
      setMessage(
        state?.mode === "quiz" ? "Your answer is saved." : "Your feedback is received. Thank you!",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your response.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="student-shell">
      <header className="student-brand">
        <Brand />
        <Button variant="ghost" size="sm" asChild>
          <Link to="/">
            <ArrowLeft />
            Teacher view
          </Link>
        </Button>
      </header>
      {!joined ? (
        <>
          <div className="student-heading">
            <div className="eyebrow mb-4">YOUR VOICE MATTERS</div>
            <h1>Join your classroom.</h1>
            <p className="subtitle">Feedback Without Fear of Judgement.</p>
          </div>
          <form
            className="join-form"
            onSubmit={(e) => {
              e.preventDefault();
              void join();
            }}
          >
            <label className="field-label text-center">
              Enter your teacher’s session code
              <input
                autoFocus
                className="form-field join-input"
                aria-label="Session code"
                placeholder="ABC123"
                maxLength={6}
                minLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              />
            </label>
            <Button className="w-full h-12" type="submit" disabled={busy || !token}>
              {busy ? "Joining…" : "Join class"}
              <ArrowRight />
            </Button>
            {error && (
              <div role="alert" className="error-text">
                {error}
              </div>
            )}
            <div className="flex justify-center gap-2 items-center text-muted-foreground text-xs mt-7">
              <ShieldCheck size={15} />
              No name. No email. Just your feedback.
            </div>
          </form>
        </>
      ) : (
        <>
          <div className="student-heading">
            <span className="status-pill mb-5">
              <span className={`status-dot ${state?.status === "active" ? "live" : ""}`} />
              {state?.status === "ended" ? "Class ended" : `SESSION ${code}`}
            </span>
            <h1>{state?.title ?? "Connecting to your class…"}</h1>
            <p className="subtitle">
              {state?.status === "ended"
                ? "Thanks for being part of today’s class."
                : state?.mode === "quiz"
                  ? "Choose your answer. Your voice stays anonymous."
                  : "How is the class going for you?"}
            </p>
          </div>
          {query.error && (
            <div role="alert" className="error-text">
              {query.error.message}
            </div>
          )}
          {state?.status === "ended" ? (
            <div className="info-box text-center">
              <Check size={30} className="mx-auto text-green mb-3" />
              This session is closed. Your responses have been saved.
            </div>
          ) : (
            <>
              {state?.mode === "quiz" && (
                <section className="mb-7">
                  {q ? (
                    <>
                      <div className="eyebrow mb-3">QUIZ QUESTION</div>
                      <h2 className="question-text">{q.question}</h2>
                      {q.state === "revealed" && q.correct !== null && (
                        <div className="success-text">
                          Correct answer: Option {"ABCD"[q.correct]} · {q.options[q.correct]}
                        </div>
                      )}
                      {q.state !== "open" && (
                        <div className="info-box mt-4 flex gap-2 items-center">
                          <LockKeyhole size={15} />
                          {q.state === "draft"
                            ? "Wait for your teacher to open answering."
                            : "Answering is closed. Your final answer is locked."}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="info-box text-center">
                      Your teacher is preparing a question.
                    </div>
                  )}
                </section>
              )}
              <div className="student-responses">
                {feedbackLabels.map((label, i) => {
                  const Icon = responseIcons[i] ?? Activity;
                  const chosen = state?.mode === "quiz" ? q?.answer === i : last === i;
                  return (
                    <Button
                      key={label}
                      variant="outline"
                      className={`student-response response-${responseColors[i]} ${chosen ? "chosen" : ""}`}
                      disabled={!allowed || busy}
                      onClick={() => void respond(i)}
                    >
                      <Icon />
                      <span>{state?.mode === "quiz" ? `Option ${"ABCD"[i]}` : label}</span>
                      {state?.mode === "quiz" && q?.options[i] && (
                        <span className="text-xs text-foreground">{q.options[i]}</span>
                      )}
                    </Button>
                  );
                })}
              </div>
              {message && (
                <div role="status" className="success-text">
                  {message}
                </div>
              )}
              {error && (
                <div role="alert" className="error-text">
                  {error}
                </div>
              )}
            </>
          )}
          <div className="text-center text-muted-foreground text-xs mt-8">
            Anonymous participant · {state?.participant ?? "…"}
          </div>
          <div className="text-center mt-5">
            <Button
              variant="ghost"
              onClick={() => {
                sessionStorage.removeItem("class-pulse-session");
                setJoined(false);
                setCode("");
                setError("");
                setMessage("");
              }}
            >
              Leave classroom
            </Button>
          </div>
        </>
      )}
      <footer className="footer-line justify-center mt-14">
        <span className="flex gap-2 items-center">
          <ShieldCheck size={13} />
          Your identity stays private. Always.
        </span>
      </footer>
    </main>
  );
}
