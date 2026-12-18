import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  LayoutDashboard,
  FileText,
  Cpu,
  ShieldCheck,
  Users,
  MessageSquare,
  Clock3,
  Play,
  Square,
  ChevronRight,
  ChevronDown,
  Download,
  LogOut,
  Settings2,
  Plus,
  Radio,
  CircleHelp,
  Check,
  BookOpen,
  Bell,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable-client";
import { supabase } from "@/integrations/supabase/client";
import { getDashboard, startClass, controlClass } from "@/lib/class-pulse.functions";
import {
  feedbackLabels,
  responseColors,
  percentage,
  unanswered,
  roundPhase,
  reportClearsIn,
  ROUND_DISPLAY_MS,
  type Report,
  type Question,
  type Round,
} from "@/lib/class-pulse";
import { downloadReport } from "@/lib/report-pdf";
import { HardwareSetup } from "./hardware-setup";
import { Brand, Modal, responseIcons } from "./pulse-shared";
import { ThemePreview, type PreviewTheme } from "./theme-preview";
export function TeacherDashboard() {
  const [theme, setTheme] = useState<PreviewTheme>("classic");
  const { data: auth } = lovable.auth.useSession();
  const router = useRouter();
  const qc = useQueryClient();
  const get = useServerFn(getDashboard),
    start = useServerFn(startClass),
    control = useServerFn(controlClass);
  const [view, setView] = useState("dashboard");
  const [modal, setModal] = useState<"start" | "question" | "end" | "help" | "hardware" | null>(
    null,
  );
  const [title, setTitle] = useState("");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", "", "", ""]);
  const [correct, setCorrect] = useState(0);
  const [busy, setBusy] = useState(false);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [now, setNow] = useState(Date.now());
  const [dismissed, setDismissed] = useState<{ id: string; at: number } | null>(null);
  const [showRounds, setShowRounds] = useState(false);
  const query = useQuery({
    queryKey: ["dashboard", auth?.user.id ?? "signed-out"],
    queryFn: () => get(),
    enabled: !!auth,
    refetchInterval: 15000,
  });
  const current = query.data?.sessions.find((s) => s.status === "active");
  const questions = query.data?.questions ?? [];
  const q = questions.at(-1);
  const reports = query.data?.reports ?? [];
  const rounds = query.data?.rounds ?? [];
  const round = rounds.at(-1);
  const wasDismissed = !!round?.id && dismissed?.id === round.id;
  const timedPhase = roundPhase(round, now);
  const phase = wasDismissed && timedPhase === "showing" ? "hidden" : timedPhase;
  const clearsIn = phase === "showing" ? reportClearsIn(round, now) : 0;
  const clearedAt = round
    ? wasDismissed && dismissed
      ? dismissed.at
      : new Date(round.closes_at).getTime() + ROUND_DISPLAY_MS
    : 0;
  const justCleared = !!round && phase === "hidden" && now >= clearedAt && now < clearedAt + 6000;
  const pastRounds = rounds.filter((r) => new Date(r.closes_at).getTime() <= now).reverse();
  const completedRounds = pastRounds.length;
  const counts = phase === "hidden" ? [0, 0, 0, 0] : (round?.feedback ?? [0, 0, 0, 0]);
  const total = counts.reduce((a, b) => a + b, 0);
  const secondsLeft = round
    ? Math.max(0, Math.ceil((new Date(round.closes_at).getTime() - now) / 1000))
    : 0;
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!auth || !current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void qc.invalidateQueries({ queryKey: ["dashboard"] }), 100);
    };
    const channel = supabase
      .channel(`class-${current.id}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "classroom_sessions",
          filter: `id=eq.${current.id}`,
        },
        refresh,
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "quiz_questions",
          filter: `session_id=eq.${current.id}`,
        },
        refresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "understanding_rounds",
          filter: `session_id=eq.${current.id}`,
        },
        refresh,
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "quiz_questions",
          filter: `session_id=eq.${current.id}`,
        },
        refresh,
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") refresh();
      });
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [auth, current?.id, qc]);
  async function run(fn: () => Promise<unknown>, success?: string) {
    setBusy(true);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["dashboard"] });
      setModal(null);
      if (success) toast.success(success);
    } catch (e) {
      toast.error(
        e instanceof Error && !/fetch|network/i.test(e.message)
          ? e.message
          : "Could not reach the server. Nothing was lost — please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function action(
    a: "understanding" | "round" | "quiz" | "open" | "closed" | "revealed" | "end",
    success?: string,
  ) {
    if (current) void run(() => control({ data: { session: current.id, action: a } }), success);
  }
  const elapsed = current
    ? Math.max(0, Math.floor((now - new Date(current.created_at).getTime()) / 60000))
    : 0;
  const name = auth?.user.name ?? auth?.user.email ?? "Teacher";
  return (
    <div className="app-layout" data-theme={theme}>
      <aside className="sidebar">
        <div>
          <Brand />
          <p className="sidebar-caption">Feedback without fear.</p>
        </div>
        <nav>
          <div className="nav-label">WORKSPACE</div>
          <Button
            variant="ghost"
            className={`nav-item ${view === "dashboard" ? "active" : ""}`}
            onClick={() => setView("dashboard")}
          >
            <LayoutDashboard size={18} />
            Live dashboard
          </Button>
          <Button
            variant="ghost"
            className={`nav-item ${view === "reports" ? "active" : ""}`}
            onClick={() => setView("reports")}
          >
            <FileText size={18} />
            Session reports<span className="ml-auto text-xs">{reports.length}</span>
          </Button>
          <Button variant="ghost" className="nav-item" onClick={() => setModal("hardware")}>
            <Cpu size={18} />
            Button units
          </Button>
        </nav>
        <div className="sidebar-bottom">
          <Button variant="ghost" className="nav-item" onClick={() => setModal("help")}>
            <CircleHelp size={18} />
            Help & information
          </Button>
          <div className="privacy-note">
            <ShieldCheck size={18} className="text-green mb-2" />
            <strong className="text-foreground">Anonymous by design.</strong>
            <br />
            Every voice matters.
            <br />
            No names. No judgement.
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="topbar">
          <div className="topbar-title">
            Workspace <span className="mx-2 text-muted-foreground">/</span>
            <span className="text-foreground">
              {view === "dashboard" ? "Live dashboard" : "Session reports"}
            </span>
          </div>
          <div className="account">
            {auth ? (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Manage account"
                  aria-label="Manage account"
                  onClick={() => {
                    const r = lovable.auth.openAccount({ locale: "en" });
                    if (r.error) toast.error(r.error.message);
                  }}
                >
                  <Settings2 />
                </Button>
                <ThemePreview theme={theme} onChange={setTheme} />
                <Button
                  variant="ghost"
                  size="icon"
                  className="mobile-only"
                  title="Help & information"
                  aria-label="Help & information"
                  onClick={() => setModal("help")}
                >
                  <CircleHelp />
                </Button>
                <div className="avatar">{name.slice(0, 1).toUpperCase()}</div>
                <span className="account-name text-xs">{name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Sign out"
                  aria-label="Sign out"
                  onClick={() => {
                    void lovable.auth.signOut({ callbackURL: "/" }).then((r) => {
                      if (r.error) toast.error(r.error.message);
                      else void router.invalidate();
                    });
                  }}
                >
                  <LogOut />
                </Button>
              </>
            ) : (
              <>
                <ThemePreview theme={theme} onChange={setTheme} />
                <Button
                  variant="ghost"
                  onClick={() => {
                    void lovable.auth
                      .signIn({ callbackURL: "/", errorCallbackURL: "/", locale: "en" })
                      .then((r) => {
                        if (r.error) toast.error(r.error.message);
                        else void router.invalidate();
                      });
                  }}
                >
                  Sign in
                </Button>
                <Button
                  onClick={() => {
                    void lovable.auth
                      .signUp({ callbackURL: "/", errorCallbackURL: "/", locale: "en" })
                      .then((r) => {
                        if (r.error) toast.error(r.error.message);
                        else void router.invalidate();
                      });
                  }}
                >
                  Create account
                </Button>
              </>
            )}
          </div>
        </header>
        <main className="dashboard">
          <div className="page-heading">
            <div>
              <h1>{view === "dashboard" ? "Live dashboard" : "Session reports"}</h1>
              <div className="subtitle">
                {view === "dashboard"
                  ? "A little feedback. A better classroom."
                  : "Every class, captured in one place."}
              </div>
            </div>
            <span className="subtitle">
              {new Date(now).toLocaleDateString("en", {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          </div>
          {query.error && (
            <p className="error-text">
              {query.error.message}{" "}
              <Button variant="link" onClick={() => void query.refetch()}>
                Try again
              </Button>
            </p>
          )}
          {view === "dashboard" ? (
            <>
              <section className="session-band">
                <div className="session-left">
                  <div className="session-icon">
                    <BookOpen size={23} />
                  </div>
                  <div>
                    <div className="flex gap-3 items-center mb-2">
                      <span className="eyebrow">CURRENT SESSION</span>
                      <span className="status-pill">
                        <span className={`status-dot ${current ? "live" : ""}`} />
                        {current ? "Class in progress" : "Not started"}
                      </span>
                    </div>
                    <strong>{current?.title ?? "Ready for your next class?"}</strong>
                  </div>
                </div>
                <div className="session-actions">
                  <Button
                    className="signal-start"
                    disabled={busy || !!current || (!!auth && query.isPending)}
                    onClick={() =>
                      auth ? setModal("start") : toast.info("Sign in to start your class.")
                    }
                  >
                    <Play size={15} />
                    CLASS STARTED
                  </Button>
                  <Button
                    variant="outline"
                    className="signal-end"
                    disabled={!current || busy}
                    onClick={() => setModal("end")}
                  >
                    <Square size={14} />
                    END PERIOD
                  </Button>
                </div>
              </section>
              <section className="metrics">
                {[
                  {
                    label: "Students participated",
                    value: current?.participated ?? 0,
                    foot: "Unique physical units that responded",
                    icon: Users,
                    color: "text-blue",
                  },
                  {
                    label: "Total responses",
                    value: current?.total_responses ?? 0,
                    foot: "Every accepted response counts",
                    icon: MessageSquare,
                    color: "text-green",
                  },
                  {
                    label: "Session duration",
                    value: `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`,
                    foot: current ? "Class is in progress" : "Waiting for class to start",
                    icon: Clock3,
                    color: "text-yellow",
                  },
                ].map((m) => (
                  <article className="metric" key={m.label}>
                    <div className="metric-header">
                      {m.label}
                      <m.icon size={18} className={m.color} />
                    </div>
                    <div className="metric-value">{m.value}</div>
                    <div className="metric-footer">{m.foot}</div>
                  </article>
                ))}
              </section>
              <div className="mode-bar">
                <div className="mode-tabs">
                  <Button
                    variant="ghost"
                    className={`mode-tab ${current?.mode !== "quiz" ? "selected" : ""}`}
                    disabled={busy}
                    onClick={() =>
                      current
                        ? action("understanding")
                        : toast.info("Start a class to collect understanding feedback.")
                    }
                  >
                    <Activity />
                    Understanding mode
                  </Button>
                  <Button
                    variant="ghost"
                    className={`mode-tab ${current?.mode === "quiz" ? "selected" : ""}`}
                    disabled={busy}
                    onClick={() =>
                      current ? action("quiz") : toast.info("Start a class to create a quiz.")
                    }
                  >
                    <CircleHelp />
                    Quiz mode
                  </Button>
                </div>
                <span className="status-pill">
                  <Radio size={12} />
                  {current ? "Updating live" : "Waiting for a session"}
                </span>
              </div>
              <div className="dashboard-columns">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>{current?.mode === "quiz" ? "Live quiz" : "Classroom understanding"}</h2>
                    <span className="text-xs text-muted-foreground">
                      {current?.mode === "quiz"
                        ? `${questions.length} questions`
                        : "Response overview"}
                    </span>
                  </div>
                  <div className="panel-content">
                    {current?.mode === "quiz" ? (
                      <>
                        {q ? (
                          <QuizView q={q} joined={current.joined} />
                        ) : (
                          <div className="empty-reports">
                            <CircleHelp className="mx-auto mb-3" size={32} />
                            <strong className="text-foreground">
                              Your first question starts here.
                            </strong>
                            <br />
                            No quiz questions yet.
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 mt-5">
                          {(!q || q.state === "revealed" || q.state === "draft") && (
                            <Button disabled={busy} onClick={() => setModal("question")}>
                              <Plus />
                              New question
                            </Button>
                          )}
                          {q?.state === "draft" && (
                            <Button disabled={busy} onClick={() => action("open")}>
                              <Play />
                              ANSWER NOW
                            </Button>
                          )}
                          {q?.state === "open" && (
                            <Button
                              variant="destructive"
                              disabled={busy}
                              onClick={() => action("closed")}
                            >
                              <Square />
                              STOP ANSWERING
                            </Button>
                          )}
                          {q?.state === "closed" && (
                            <Button disabled={busy} onClick={() => action("revealed")}>
                              <Check />
                              Reveal correct answer
                            </Button>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        {phase === "showing" && (
                          <div className="round-countdown" role="status">
                            <div className="round-countdown-row">
                              <span className="countdown-text">
                                Round {round?.position} report on screen · clearing in{" "}
                                <strong>{clearsIn}s</strong>
                              </span>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  round?.id && setDismissed({ id: round.id, at: Date.now() })
                                }
                              >
                                Dismiss now
                              </Button>
                            </div>
                            <div className="countdown-track">
                              <div
                                className="countdown-fill"
                                style={{
                                  width: `${(clearsIn / (ROUND_DISPLAY_MS / 1000)) * 100}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}
                        {justCleared && (
                          <div className="round-kept" role="status">
                            <Check size={16} />
                            Round {round?.position} kept for this period · board cleared and ready
                            for the next check
                          </div>
                        )}
                        <div className="feedback-grid">
                          {feedbackLabels.map((label, i) => {
                            const Icon = responseIcons[i] ?? Activity;
                            return (
                              <div
                                key={label}
                                className={`feedback-stat response-${responseColors[i]}`}
                              >
                                <Icon className="response-icon" size={24} />
                                <div className="feedback-label">{label}</div>
                                <div className="feedback-count">{counts[i] ?? 0}</div>
                                <span className="response-percentage">
                                  {percentage(counts[i] ?? 0, total)}%
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <div className="chart-wrap">
                          <div className="donut">
                            <svg
                              viewBox="0 0 160 160"
                              aria-label="Understanding response distribution"
                            >
                              <circle
                                cx="80"
                                cy="80"
                                r="65"
                                strokeWidth="12"
                                className="donut-base"
                              />
                              {counts.map((count, i) => {
                                const before = counts.slice(0, i).reduce((a, b) => a + b, 0);
                                return (
                                  <circle
                                    key={i}
                                    cx="80"
                                    cy="80"
                                    r="65"
                                    strokeWidth="12"
                                    className={`donut-segment response-${responseColors[i]}`}
                                    strokeDasharray={`${total ? (count / total) * 408.4 : 0} 408.4`}
                                    strokeDashoffset={total ? (-before / total) * 408.4 : 0}
                                  />
                                );
                              })}
                            </svg>
                            <div className="donut-center">
                              {total}
                              <small>Total feedback</small>
                            </div>
                          </div>
                          <div className="legend">
                            {feedbackLabels.map((label, i) => (
                              <div
                                className={`legend-row response-${responseColors[i]}`}
                                key={label}
                              >
                                <span className="legend-label">
                                  <span className="legend-dot" />
                                  {label}
                                </span>
                                <span>{percentage(counts[i] ?? 0, total)}%</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="round-actions">
                          <Button
                            className={`signal-round ${justCleared ? "ready-pulse" : ""}`}
                            disabled={busy || !current || phase === "open"}
                            onClick={() => action("round")}
                          >
                            <Play />
                            UNDERSTOOD?
                          </Button>
                          <span className="subtitle">
                            {phase === "open"
                              ? `Round ${round?.position} · voting closes in ${secondsLeft}s`
                              : phase === "showing"
                                ? `Round ${round?.position} report · ${round?.participated ?? 0} units responded`
                                : `${completedRounds} completed round${completedRounds === 1 ? "" : "s"} kept for this period`}
                          </span>
                        </div>
                        <div className="waiting">
                          <Radio size={14} />
                          {phase === "open"
                            ? "Voting is open on the physical units."
                            : phase === "showing"
                              ? "Voting closed. The report stays in this period's summary after it clears from view."
                              : current
                                ? "Press UNDERSTOOD? to start a 10-second feedback round."
                                : "Start a class to collect understanding feedback."}
                        </div>
                        {pastRounds.length > 0 && (
                          <div className="round-history">
                            <button
                              type="button"
                              className="round-history-toggle"
                              aria-expanded={showRounds}
                              onClick={() => setShowRounds((v) => !v)}
                            >
                              <span>
                                Rounds this period
                                <span className="round-history-count">{pastRounds.length}</span>
                              </span>
                              <ChevronDown size={16} className={showRounds ? "rotate-180" : ""} />
                            </button>
                            {showRounds && (
                              <div className="round-history-list">
                                {pastRounds.map((r) => (
                                  <RoundRow key={r.id ?? r.position} round={r} />
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </section>
                <div className="right-stack">
                  <section className="panel">
                    <div className="panel-heading">
                      <h2>Session details</h2>
                      <BookOpen size={16} className="text-muted-foreground" />
                    </div>
                    <div className="panel-content">
                      <div className="session-detail">
                        <span>Session status</span>
                        <span className={current ? "text-green" : "text-muted-foreground"}>
                          {current ? "In progress" : "Not started"}
                        </span>
                      </div>
                      <div className="session-detail">
                        <span>Units assigned to class</span>
                        <span>{current?.joined ?? 0}</span>
                      </div>
                      <div className="session-detail">
                        <span>Active mode</span>
                        <span>{current?.mode === "quiz" ? "Quiz" : "Understanding"}</span>
                      </div>
                      <div className="session-detail">
                        <span>Feedback rounds this period</span>
                        <span>{completedRounds}</span>
                      </div>
                      <div className="session-detail">
                        <span>Student identity</span>
                        <span className="flex gap-1.5 items-center">
                          <ShieldCheck size={12} className="text-green" />
                          Anonymous
                        </span>
                      </div>
                      <div className="invite-strip">
                        <span>Physical button units</span>
                        <Button
                          variant="link"
                          className="p-0 h-auto text-xs"
                          onClick={() => setModal("hardware")}
                        >
                          Manage units
                          <ChevronRight size={13} />
                        </Button>
                      </div>
                      <p className="subtitle mt-4">
                        Hardware integration pending · connection not verified
                      </p>
                    </div>
                  </section>
                  <section className="panel">
                    <div className="panel-heading">
                      <h2>Recent reports</h2>
                      <Button
                        variant="link"
                        className="p-0 h-auto text-xs"
                        onClick={() => setView("reports")}
                      >
                        View all
                        <ChevronRight size={12} />
                      </Button>
                    </div>
                    <div className="panel-content">
                      {reports.length ? (
                        reports
                          .slice(0, 3)
                          .map((r) => (
                            <ReportRow key={r.id} report={r} onOpen={() => setSelectedReport(r)} />
                          ))
                      ) : (
                        <div className="empty-reports">
                          <FileText size={27} className="mx-auto mb-2" />
                          No reports yet.
                          <br />
                          Your completed classes will appear here.
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            </>
          ) : (
            <section className="panel">
              <div className="panel-heading">
                <h2>Previous class reports</h2>
                <span className="text-xs text-muted-foreground">{reports.length} saved</span>
              </div>
              <div className="panel-content">
                {reports.length ? (
                  reports.map((r) => (
                    <ReportRow key={r.id} report={r} onOpen={() => setSelectedReport(r)} />
                  ))
                ) : (
                  <div className="empty-reports">No completed classes yet.</div>
                )}
              </div>
            </section>
          )}
          <footer className="footer-line">
            <span className="flex gap-2 items-center">
              <ShieldCheck size={12} />
              Feedback Without Fear of Judgement.
            </span>
            <span>CLASS PULSE · A voice for every student</span>
          </footer>
        </main>
      </div>
      {modal === "hardware" && (
        <Modal title="Physical button units" onClose={() => setModal(null)}>
          <HardwareSetup devices={query.data?.devices ?? []} active={!!current} signedIn={!!auth} />
        </Modal>
      )}
      {modal === "start" && (
        <Modal title="Start a new class" onClose={() => setModal(null)}>
          <p className="subtitle mb-6">
            Collection activates for your assigned physical units. Hardware connection is not
            verified.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => start({ data: { title } }));
            }}
          >
            <label className="field-label">
              Class or subject name
              <input
                autoFocus
                required
                maxLength={120}
                className="form-field"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Computer Science · Period 3"
              />
            </label>
            <div className="modal-actions">
              <Button type="button" variant="ghost" onClick={() => setModal(null)}>
                Cancel
              </Button>
              <Button disabled={busy} type="submit">
                <Play />
                {busy ? "Starting…" : "Start class"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {modal === "question" && (
        <Modal title="Create a quiz question" onClose={() => setModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (current)
                void run(() =>
                  control({
                    data: {
                      session: current.id,
                      action: "question",
                      payload: { question, options, correct },
                    },
                  }),
                );
            }}
          >
            <label className="field-label mt-4">
              Question
              <textarea
                className="form-field"
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={1000}
              />
            </label>
            {options.map((o, i) => (
              <label key={i} className="field-label">
                Option {"ABCD"[i]}
                <input
                  className="form-field"
                  required
                  maxLength={300}
                  value={o}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))
                  }
                />
              </label>
            ))}
            <label className="field-label">
              Correct answer
              <select
                className="form-field"
                value={correct}
                onChange={(e) => setCorrect(Number(e.target.value))}
              >
                {options.map((_, i) => (
                  <option key={i} value={i}>
                    Option {"ABCD"[i]}
                  </option>
                ))}
              </select>
            </label>
            <div className="modal-actions">
              <Button disabled={busy} type="submit">
                <Plus />
                Create question
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {modal === "end" && (
        <Modal title="End this period?" onClose={() => setModal(null)}>
          <p className="subtitle mt-4">
            Responses will close and all {completedRounds} completed feedback round
            {completedRounds === 1 ? "" : "s"} and quiz results will be saved together as this
            period's summary.
          </p>
          <div className="modal-actions">
            <Button variant="ghost" onClick={() => setModal(null)}>
              Keep teaching
            </Button>
            <Button
              variant="destructive"
              className="signal-end"
              disabled={busy}
              onClick={() => action("end", "Period summary saved.")}
            >
              <Square />
              {busy ? "Saving…" : "End period & save summary"}
            </Button>
          </div>
        </Modal>
      )}
      {modal === "help" && (
        <Modal title="Privacy & classroom feedback" onClose={() => setModal(null)}>
          <p className="info-box mt-4">
            Students use physical four-button units only. No student website or joining is required.
            Each unit gives one response per 10-second feedback round and one answer per quiz
            question; the first press is final. Reports contain classroom totals, never individual
            student histories.
          </p>
        </Modal>
      )}
      {selectedReport && (
        <Modal title={selectedReport.title} onClose={() => setSelectedReport(null)}>
          <div className="session-detail">
            <span>Students participated</span>
            <strong>{selectedReport.report.session.participated}</strong>
          </div>
          <div className="session-detail">
            <span>Total responses</span>
            <strong>{selectedReport.report.session.total_responses}</strong>
          </div>
          {feedbackLabels.map((label, i) => (
            <div key={label} className="session-detail">
              <span>{label}</span>
              <span>
                {selectedReport.report.session.feedback[i] ?? 0} ·{" "}
                {percentage(
                  selectedReport.report.session.feedback[i] ?? 0,
                  selectedReport.report.session.feedback.reduce((a, b) => a + b, 0),
                )}
                %
              </span>
            </div>
          ))}
          {(selectedReport.report.rounds ?? []).length > 0 && (
            <div className="round-history-list mt-4">
              <div className="eyebrow">FEEDBACK ROUNDS</div>
              {(selectedReport.report.rounds ?? []).map((r) => (
                <RoundRow key={r.position} round={r} />
              ))}
            </div>
          )}
          {selectedReport.report.questions.map((q) => (
            <div key={q.id} className="mt-5">
              <QuizView
                q={{ ...q, state: "revealed" }}
                joined={selectedReport.report.session.joined}
              />
            </div>
          ))}
          <Button className="mt-5" onClick={() => downloadReport(selectedReport)}>
            <Download />
            Download PDF
          </Button>
        </Modal>
      )}
    </div>
  );
}
function RoundRow({ round }: { round: Round }) {
  const feedback = round.feedback ?? [];
  const total = feedback.reduce((a, b) => a + b, 0);
  return (
    <div className="round-row">
      <div className="round-row-head">
        <strong>Round {round.position}</strong>
        <span>
          {new Date(round.started_at).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}{" "}
          · {round.participated} unit{round.participated === 1 ? "" : "s"} responded
        </span>
      </div>
      <div
        className="round-bar"
        role="img"
        aria-label={feedbackLabels.map((l, i) => `${l}: ${feedback[i] ?? 0}`).join(", ")}
      >
        {feedback.map((n, i) =>
          n > 0 ? (
            <span key={i} className={`response-${responseColors[i]}`} style={{ flexGrow: n }} />
          ) : null,
        )}
      </div>
      <div className="round-counts">
        {feedbackLabels.map((label, i) => (
          <span key={label} className={`response-${responseColors[i]}`}>
            <i className="legend-dot" />
            {label}
            <b>{feedback[i] ?? 0}</b>
          </span>
        ))}
      </div>
      {total === 0 && <div className="round-empty">No unit responded in this round.</div>}
    </div>
  );
}
function ReportRow({ report, onOpen }: { report: Report; onOpen: () => void }) {
  return (
    <div className="report-row">
      <FileText size={19} className="text-blue shrink-0" />
      <Button
        variant="ghost"
        className="min-w-0 flex-1 h-auto p-0 justify-start text-left whitespace-normal"
        onClick={onOpen}
      >
        <span>
          <span className="block text-xs">{report.title}</span>
          <span className="block text-muted-foreground text-[10px] mt-1">
            {new Date(report.created_at).toLocaleDateString()} ·{" "}
            {report.report.session.participated} students
          </span>
        </span>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        title="Download PDF"
        aria-label={`Download ${report.title} PDF`}
        onClick={() => downloadReport(report)}
      >
        <Download size={15} />
      </Button>
    </div>
  );
}
function QuizView({ q, joined }: { q: Question; joined: number }) {
  return (
    <div>
      <div className="eyebrow mb-3">
        QUESTION {q.position} · {q.state.toUpperCase()}
      </div>
      <div className="question-text">{q.question}</div>
      <div className="quiz-options">
        {q.options.map((o, i) => (
          <div key={i} className={`quiz-option response-${responseColors[i]}`}>
            <span className="response-percentage font-bold">{"ABCD"[i]}</span>
            <span className="flex-1 text-xs">{o}</span>
            {q.state === "revealed" && q.correct === i && (
              <Check size={16} className="text-green" />
            )}
            {(q.state === "closed" || q.state === "revealed") && (
              <strong>{q.distribution[i] ?? 0}</strong>
            )}
          </div>
        ))}
      </div>
      {(q.state === "closed" || q.state === "revealed") && (
        <div className="info-box">
          Unanswered (NULL): {q.unanswered ?? unanswered(joined, q.distribution)}
          {q.state === "revealed" && (
            <> · Correct: {percentage(q.distribution[q.correct] ?? 0, joined)}%</>
          )}{" "}
          · Most selected:{" "}
          {q.distribution.some((n) => n > 0)
            ? q.distribution
                .map((n, i) => (n === Math.max(...q.distribution) ? "ABCD"[i] : null))
                .filter(Boolean)
                .join(", ")
            : "None"}
        </div>
      )}
    </div>
  );
}
