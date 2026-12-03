"use client";

import { ArrowRight, ClipboardCheck } from "lucide-react";
import Link from "next/link";

import GuidelineAcknowledgementPanel from "@/components/guidelines/GuidelineAcknowledgementPanel";
import QueueStats from "@/components/queue/QueueStats";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { useProjectGuidelines } from "@/hooks/useProjectGuidelines";
import { useQueue } from "@/hooks/useQueue";
import { useQueueStats } from "@/hooks/useQueueStats";
import { useAuth } from "@/providers/AuthProvider";
import type { QueueRecord } from "@/services/queue";

const actionStates = ["IN_PROGRESS", "RETURNED", "ASSIGNED"];
const completedStates = new Set([
  "SUBMITTED",
  "FLAGGED",
  "SUPERVISOR_REVIEW",
  "APPROVED",
  "EXPORTED",
]);

export default function AnnotatorDashboard() {
  const { activeProject, profile } = useAuth();
  const queue = useQueue();
  const stats = useQueueStats();
  const guidelines = useProjectGuidelines();

  if (queue.isLoading || stats.isLoading) {
    return <PageSkeleton />;
  }

  if (queue.isError || stats.isError || !queue.data || !stats.data) {
    return (
      <section className="surface-card space-y-3 p-5" role="alert">
        <h1 className="text-lg font-semibold">Your work overview couldn’t load</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Your assignments are unchanged. Retry to refresh your project queue.
        </p>
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            void queue.refetch();
            void stats.refetch();
          }}
        >
          Retry
        </button>
      </section>
    );
  }

  const records = queue.data;
  const actionRecords = records
    .filter((record) => actionStates.includes(record.state))
    .sort(
      (left, right) =>
        actionStates.indexOf(left.state) - actionStates.indexOf(right.state),
    );
  const nextRecord = actionRecords[0] ?? null;
  const completedCount = records.filter((record) =>
    completedStates.has(record.state),
  ).length;
  const completionPercent =
    records.length === 0 ? 0 : Math.round((completedCount / records.length) * 100);
  const canAnnotate =
    guidelines.isSuccess &&
    (!guidelines.data.published || guidelines.data.acknowledged);

  return (
    <div className="space-y-7">
      <header className="dashboard-hero p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="absolute -right-16 -top-28 size-80 rounded-full bg-accent-500/20 blur-3xl"
        />
        <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-80">
              Annotator workspace
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Welcome, {profile?.full_name?.split(/\s+/)[0] || "Annotator"}
            </h1>
            <p className="mt-3 text-sm leading-6 opacity-85 sm:text-base">
              Your assignments for{" "}
              <span className="font-semibold">
                {activeProject?.name ?? "your project"}
              </span>
              .
            </p>
          </div>
          <Link
            href="/queue"
            className="button-primary button-primary-accent shrink-0"
          >
            Open your queue
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>

      {guidelines.data && (
        <GuidelineAcknowledgementPanel guidelines={guidelines.data} />
      )}
      {guidelines.isError && (
        <p role="alert" className="surface-card p-4 text-sm text-amber-800 dark:text-amber-300">
          Project guidelines couldn’t be checked. Retry before opening an annotation.
          <button
            type="button"
            className="ml-2 underline"
            onClick={() => void guidelines.refetch()}
          >
            Retry
          </button>
        </p>
      )}

      <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <article className="surface-card flex min-h-56 flex-col justify-between gap-6 border-brand-600/20 p-5 sm:p-7">
          <div>
            <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-100">
              <ClipboardCheck size={22} aria-hidden="true" />
            </div>
            <h2 className="text-lg font-semibold">
              {nextRecord ? "Pick up where you left off" : "You’re caught up"}
            </h2>
            {nextRecord ? (
              <div className="mt-2 space-y-1">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Next record:{" "}
                  <span className="font-semibold text-foreground">
                    {nextRecord.record_id}
                  </span>
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {nextRecord.language.replaceAll("_", " ")} ·{" "}
                  {formatState(nextRecord.state)}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                {records.length > 0
                  ? "There are no assigned records waiting for annotation."
                  : "No records are assigned to you yet. Check your guidelines or ask your supervisor about upcoming work."}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {nextRecord && (
              <Link
                href={`/queue/${nextRecord.id}`}
                aria-disabled={!canAnnotate}
                onClick={(event) => {
                  if (!canAnnotate) event.preventDefault();
                }}
                className={`button-primary inline-flex items-center gap-2 ${
                  !canAnnotate ? "pointer-events-none opacity-50" : ""
                }`}
              >
                {nextRecord.state === "IN_PROGRESS"
                  ? "Continue annotation"
                  : "Start annotation"}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
            <Link href="/queue" className="button-secondary">
              View full queue
            </Link>
          </div>
          {nextRecord && !canAnnotate && (
            <p className="text-sm text-amber-800 dark:text-amber-300">
              {guidelines.isError
                ? "Retry the guideline check before opening this record."
                : "Checking project guidelines before enabling annotation."}
            </p>
          )}
        </article>

        <article className="surface-card p-5 sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold">Your progress</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Records submitted or moving through review
              </p>
            </div>
            <span className="text-2xl font-semibold tabular-nums">
              {completionPercent}%
            </span>
          </div>
          <div
            className="mt-5 h-2.5 overflow-hidden rounded-full bg-surface-muted"
            role="progressbar"
            aria-label="Annotation progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completionPercent}
          >
            <div
              className="h-full rounded-full bg-brand-600 transition-[width]"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            {completedCount.toLocaleString()} of {records.length.toLocaleString()}{" "}
            assigned records submitted or in review
          </p>
        </article>
      </section>

      <section aria-label="Assignment counts">
        <QueueStats stats={stats.data} />
      </section>

      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-semibold">Next records</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Continue an in-progress item or work through returned and new assignments.
            </p>
          </div>
          <Link
            href="/queue"
            className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-100"
          >
            Open queue
          </Link>
        </div>
        {actionRecords.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No records are waiting for annotation.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {actionRecords.slice(0, 5).map((record) => (
              <li
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{record.record_id}</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {record.language.replaceAll("_", " ")}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge state={record.state} />
                  <Link
                    href={`/queue/${record.id}`}
                    aria-disabled={!canAnnotate}
                    onClick={(event) => {
                      if (!canAnnotate) event.preventDefault();
                    }}
                    className={`text-sm font-semibold text-brand-700 hover:underline dark:text-brand-100 ${
                      !canAnnotate ? "pointer-events-none opacity-50" : ""
                    }`}
                  >
                    Open
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function StatusBadge({ state }: { state: QueueRecord["state"] }) {
  const styles: Record<string, string> = {
    IN_PROGRESS:
      "bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200",
    RETURNED:
      "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200",
    ASSIGNED:
      "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  };

  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
        styles[state] ?? "bg-surface-muted text-slate-700 dark:text-slate-200"
      }`}
    >
      {formatState(state)}
    </span>
  );
}

function formatState(state: string) {
  return state
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
