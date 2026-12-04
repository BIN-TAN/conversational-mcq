"use client";

import { clearStudentDrafts } from "./session-drafts";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Eye,
  Folder,
  History,
  Loader2,
  LogOut,
  Play,
  RefreshCcw
} from "lucide-react";
import {
  endAssessmentAttempt,
  fetchAvailableAssessments,
  startAssessmentSession
} from "./api";
import {
  normalizeAssessmentStartErrorForStudent,
  startErrorRecoverySessionPublicId
} from "@/lib/student-assessment-ui/start-errors";
import type {
  AvailableAssessment,
  StructuredStudentApiError
} from "@/lib/student-assessment-ui/types";

function availabilityLabel(assessment: AvailableAssessment) {
  if (assessment.can_resume) {
    return "Assessment in progress";
  }

  if (assessment.availability_status === "completed") {
    return "Assessment completed";
  }

  if (assessment.availability_status === "ended") {
    return "Assessment ended";
  }

  if (assessment.can_start) {
    return "Available";
  }

  if (assessment.recent_reviewable_attempts.length > 0) {
    return "Past attempts only";
  }

  if (assessment.availability_state === "not_released") {
    return "Not open yet";
  }

  if (assessment.availability_state === "closed_to_new_starts") {
    return "Closed";
  }

  return "Not available now";
}

function statusClass(assessment: AvailableAssessment) {
  if (assessment.availability_status === "completed") {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }

  if (assessment.can_resume) {
    return "border-blue-200 bg-blue-50 text-blue-800";
  }

  if (assessment.can_start) {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }

  if (assessment.recent_reviewable_attempts.length > 0) {
    return "border-slate-200 bg-slate-50 text-slate-700";
  }

  return "border-amber-200 bg-amber-50 text-amber-800";
}

function attemptCardSummary(assessment: AvailableAssessment) {
  const policy = assessment.attempt_policy;
  if (policy?.maximum_attempts !== null && policy?.maximum_attempts !== undefined) {
    if (assessment.can_resume) {
      return policy.remaining_attempts === 0
        ? "You have an attempt in progress. It is your last one."
        : `You have an attempt in progress. You can start ${policy.remaining_attempts} more after this one.`;
    }
    return policy.remaining_attempts === 0
      ? `You have used all ${policy.maximum_attempts} attempts. You can still review your past attempts.`
      : `${policy.remaining_attempts} of ${policy.maximum_attempts} attempts left.`;
  }
  if (assessment.availability_status === "completed") {
    return null;
  }

  if (assessment.existing_attempt_number && assessment.existing_session_status) {
    return "You have an attempt in progress.";
  }

  const attemptsUsed = assessment.attempt_policy?.attempts_used ?? 0;
  if (attemptsUsed === 0) {
    return "You have not started this assessment yet.";
  }

  if (assessment.availability_status === "ended") {
    return "Assessment ended.";
  }

  return null;
}

function availabilityTimingNote(assessment: AvailableAssessment) {
  if (assessment.can_start && assessment.close_at_course_time) {
    return `You can start this assessment until ${assessment.close_at_course_time}.`;
  }

  return null;
}

function formatAttemptDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

export function AvailableAssessmentsClient({ userId }: { userId: string }) {
  const router = useRouter();
  const [assessments, setAssessments] = useState<AvailableAssessment[]>([]);
  const [error, setError] = useState<StructuredStudentApiError | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingAssessment, setPendingAssessment] = useState<string | null>(null);
  const [expandedAttemptHistory, setExpandedAttemptHistory] = useState<string | null>(null);
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [isPending, startTransition] = useTransition();

  // A quiet reload (page shown again) keeps the list and any message on screen while it reads.
  async function loadAssessments(options: { quiet?: boolean } = {}) {
    if (!options.quiet) {
      setError(null);
      setIsLoading(true);
    }

    try {
      const result = await fetchAvailableAssessments();
      setAssessments(result.assessments);
      return result.assessments;
    } catch (caught) {
      const apiError = caught as StructuredStudentApiError;

      if (apiError.status === 401) {
        router.push("/student/login");
        return [];
      }

      if (!options.quiet) setError(apiError);
      return [];
    } finally {
      if (!options.quiet) setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadAssessments();
    // When the browser shows this page again from its back-forward cache (for example after
    // the Back button), or the tab comes back into view, read the list again so its order and
    // availability are current without pressing Refresh.
    const reloadIfRestored = (event: PageTransitionEvent) => {
      if (event.persisted) void loadAssessments({ quiet: true });
    };
    const reloadWhenVisible = () => {
      if (document.visibilityState === "visible") void loadAssessments({ quiet: true });
    };
    window.addEventListener("pageshow", reloadIfRestored);
    document.addEventListener("visibilitychange", reloadWhenVisible);
    return () => {
      window.removeEventListener("pageshow", reloadIfRestored);
      document.removeEventListener("visibilitychange", reloadWhenVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleStart(assessment: AvailableAssessment, options?: { newAttempt?: boolean }) {
    setPendingAssessment(assessment.assessment_public_id);
    setError(null);

    try {
      const result = await startAssessmentSession(assessment.assessment_public_id, options);
      // The page is navigating to the attempt; the list is read again when the student returns.
      startTransition(() => {
        router.push(`/student/assessment/${result.session.session_public_id}`);
      });
    } catch (caught) {
      const apiError = normalizeAssessmentStartErrorForStudent(
        caught as StructuredStudentApiError
      );
      const latestAssessments = await loadAssessments();
      const latestAssessment = latestAssessments.find(
        (candidate) => candidate.assessment_public_id === assessment.assessment_public_id
      );
      const recoverySessionPublicId =
        startErrorRecoverySessionPublicId(apiError) ??
        (latestAssessment?.can_resume ? latestAssessment.existing_session_public_id : null);

      if (recoverySessionPublicId) {
        setPendingAssessment(null);
        setError(null);
        startTransition(() => {
          router.push(`/student/assessment/${recoverySessionPublicId}`);
        });
        return;
      }

      setError(apiError);
      setPendingAssessment(null);
    }
  }

  async function handleEndCurrentAttempt(assessment: AvailableAssessment) {
    if (!assessment.existing_session_public_id) {
      return;
    }

    const confirmed = window.confirm("End this attempt?\n\nYour answers stay saved, but you cannot come back to this attempt.");

    if (!confirmed) {
      return;
    }

    setPendingAssessment(assessment.assessment_public_id);
    setError(null);

    try {
      await endAssessmentAttempt(assessment.existing_session_public_id);
      await loadAssessments();
    } catch (caught) {
      const apiError = normalizeAssessmentStartErrorForStudent(
        caught as StructuredStudentApiError
      );
      const latestAssessments = await loadAssessments();
      const latestAssessment = latestAssessments.find(
        (candidate) => candidate.assessment_public_id === assessment.assessment_public_id
      );

      if (!latestAssessment?.can_resume) {
        setError(null);
        return;
      }

      setError(apiError);
    } finally {
      setPendingAssessment(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    try { clearStudentDrafts(sessionStorage); } catch { /* Optional browser storage. */ }
    router.push("/student/login");
  }

  // Mini tests arrive in the assessment-library order, folder by folder; consecutive mini tests
  // of the same folder form one group (release 42).
  const folderGroups: { folder: string | null; assessments: AvailableAssessment[] }[] = [];
  for (const assessment of assessments) {
    const folder = assessment.folder ?? null;
    const last = folderGroups[folderGroups.length - 1];
    if (last && last.folder === folder) last.assessments.push(assessment);
    else folderGroups.push({ folder, assessments: [assessment] });
  }
  // Headings only when the instructor has used folders.
  const showFolderHeadings = folderGroups.some((group) => group.folder !== null);

  function renderAssessmentCard(assessment: AvailableAssessment) {
              const isBusy =
                pendingAssessment === assessment.assessment_public_id || isPending;
              const isCompleted = assessment.availability_status === "completed";
              const canOpen = Boolean(assessment.can_resume && assessment.existing_session_public_id);
              const canStartNew = assessment.can_start && !canOpen;
              const recentAttempts = assessment.recent_reviewable_attempts;
              const attemptHistoryOpen =
                expandedAttemptHistory === assessment.assessment_public_id;
              const timingNote = availabilityTimingNote(assessment);
              const startLabel =
                assessment.latest_terminal_attempt_number || assessment.latest_completed_attempt_number
                  ? "Start another attempt"
                  : "Start assessment";

              return (
                <article
                  className="min-w-0 w-full rounded-lg border border-line bg-white p-4 shadow-soft"
                  key={assessment.assessment_public_id}
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="min-w-0 break-words text-lg font-semibold text-ink [overflow-wrap:anywhere]">
                          {assessment.title}
                        </h2>
                        <span
                          className={`inline-flex rounded-md border px-2 py-1 text-xs font-semibold ${statusClass(assessment)}`}
                          aria-label={isCompleted ? "This assessment is completed" : undefined}
                        >
                          {availabilityLabel(assessment)}
                        </span>
                      </div>
                      {!isCompleted && timingNote ? (
                        <p className="mt-3 text-sm leading-6 text-muted">
                          {timingNote}
                        </p>
                      ) : null}
                      {assessment.attempt_policy && attemptCardSummary(assessment) ? (
                        <p className="mt-1 text-xs text-muted">
                          {attemptCardSummary(assessment)}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex w-full flex-wrap gap-2 md:w-auto md:shrink-0 md:justify-end">
                      {recentAttempts.length > 0 ? (
                        <button
                          aria-expanded={attemptHistoryOpen}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-line bg-white px-4 text-sm font-semibold text-ink transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                          data-testid={`review-attempt-history-${assessment.assessment_public_id}`}
                          onClick={() =>
                            setExpandedAttemptHistory((current) =>
                              current === assessment.assessment_public_id
                                ? null
                                : assessment.assessment_public_id
                            )
                          }
                          type="button"
                        >
                          <History className="h-4 w-4" aria-hidden="true" />
                          Review previous attempts
                        </button>
                      ) : null}
                      {canStartNew ? (
                        <button
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-white transition hover:bg-[#176350] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                          data-testid={`start-assessment-${assessment.assessment_public_id}`}
                          disabled={isBusy}
                          onClick={() =>
                            void handleStart(assessment, {
                              newAttempt: Boolean(assessment.latest_completed_attempt_number)
                            })
                          }
                          type="button"
                        >
                          {isBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Play className="h-4 w-4" aria-hidden="true" />
                          )}
                          {startLabel}
                        </button>
                      ) : null}
                      {canOpen ? (
                        <>
                          <button
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-white transition hover:bg-[#176350] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                            data-testid={`resume-assessment-${assessment.assessment_public_id}`}
                            disabled={isBusy}
                            onClick={() => void handleStart(assessment)}
                            type="button"
                          >
                            {isBusy ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <Play className="h-4 w-4" aria-hidden="true" />
                            )}
                            Resume assessment
                          </button>
                          <button
                            className="inline-flex h-10 items-center justify-center rounded-md border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-800 transition hover:bg-red-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                            data-testid={`end-current-attempt-${assessment.assessment_public_id}`}
                            disabled={isBusy || !assessment.attempt_policy?.student_may_end_attempt}
                          onClick={() => void handleEndCurrentAttempt(assessment)}
                          type="button"
                        >
                            End current assessment
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                  {attemptHistoryOpen && recentAttempts.length > 0 ? (
                    <div
                      className="mt-4 border-t border-line pt-3"
                      data-testid={`attempt-history-${assessment.assessment_public_id}`}
                    >
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                        Recent attempts
                      </p>
                      <div className="mt-2 divide-y divide-line">
                        {recentAttempts.map((attempt) => (
                          <div
                            className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                            key={attempt.session_public_id}
                          >
                            <div>
                              <p className="text-sm font-semibold text-ink">
                                Attempt {attempt.attempt_number}
                              </p>
                              <p className="mt-1 text-xs text-muted">
                                {attempt.status === "completed" ? "Completed on" : "Ended on"}{" "}
                                {formatAttemptDate(attempt.ended_at)}
                              </p>
                            </div>
                            <button
                              className="inline-flex h-9 w-fit items-center justify-center gap-2 rounded-md border border-line bg-white px-3 text-xs font-semibold text-ink transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                              data-testid={`review-attempt-${attempt.session_public_id}`}
                              onClick={() =>
                                router.push(
                                  `/student/assessment/${attempt.session_public_id}?review=1`
                                )
                              }
                              type="button"
                            >
                              <Eye className="h-4 w-4" aria-hidden="true" />
                              Review attempt
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </article>
              );
  }

  return (
    <main className="min-h-screen bg-surface">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-5 md:px-6">
        <header className="flex flex-col gap-4 border-b border-line pb-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-accent">
              Student assessment
            </p>
            <h1 className="mt-1 text-3xl font-semibold text-ink">Assessments</h1>
            <p className="mt-2 text-sm text-muted">Signed in as {userId}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-line bg-white px-4 text-sm font-semibold text-ink transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              onClick={() => void loadAssessments()}
              type="button"
            >
              <RefreshCcw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
            <button
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-line bg-white px-4 text-sm font-semibold text-ink transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              onClick={() => void handleLogout()}
              type="button"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </header>

        <section className="py-6" aria-live="polite">
          {isLoading ? (
            <div className="flex items-center gap-2 rounded-lg border border-line bg-white p-4 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading assessments
            </div>
          ) : null}

          {error ? (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
              <div className="flex gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">{error.message}</p>
                  {startErrorRecoverySessionPublicId(error) ? (
                    <button
                      className="mt-3 inline-flex h-9 items-center justify-center rounded-md bg-red-900 px-3 text-xs font-semibold text-white transition hover:bg-red-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2"
                      onClick={() => {
                        const sessionPublicId = startErrorRecoverySessionPublicId(error);

                        if (sessionPublicId) {
                          router.push(`/student/assessment/${sessionPublicId}`);
                        }
                      }}
                      type="button"
                    >
                      Resume current attempt
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {!isLoading && assessments.length === 0 ? (
            <div className="rounded-lg border border-line bg-white p-6">
              <h2 className="text-lg font-semibold text-ink">No assessments available</h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                Your instructor has not opened any assessments yet. Please check back later.
              </p>
            </div>
          ) : null}

          {folderGroups.map((group, groupIndex) => (
            <section
              aria-label={showFolderHeadings ? group.folder ?? "Other mini tests" : undefined}
              className={showFolderHeadings && groupIndex > 0 ? "mt-6" : undefined}
              data-testid={`student-folder-${group.folder ?? "unfiled"}`}
              key={group.folder ?? "unfiled"}
            >
              {showFolderHeadings ? (
                <button
                  aria-expanded={!collapsedFolders[group.folder ?? ""]}
                  className="mb-3 flex w-full items-center gap-2 rounded-md text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                  data-testid={`student-folder-toggle-${group.folder ?? "unfiled"}`}
                  onClick={() =>
                    setCollapsedFolders((current) => ({
                      ...current,
                      [group.folder ?? ""]: !current[group.folder ?? ""]
                    }))
                  }
                  type="button"
                >
                  {collapsedFolders[group.folder ?? ""] ? (
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  )}
                  <Folder className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <h2 className="min-w-0 break-words text-base font-semibold text-ink">
                    {group.folder ?? "Other mini tests"}
                  </h2>
                  <span className="shrink-0 text-xs text-muted">
                    {group.assessments.length} mini test{group.assessments.length === 1 ? "" : "s"}
                  </span>
                </button>
              ) : null}
              {collapsedFolders[group.folder ?? ""] && showFolderHeadings ? null : (
                <div className="grid min-w-0 gap-3">
                  {group.assessments.map((assessment) => renderAssessmentCard(assessment))}
                </div>
              )}
            </section>
          ))}
        </section>
      </div>
    </main>
  );
}
