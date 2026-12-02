"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import type { Draft } from "./gpFormApi";

type ApplicationProgressCardProps = {
  draft: Draft;
  firstName: string;
  eventName?: string | null;
};

export default function ApplicationProgressCard({ firstName, eventName, draft }: ApplicationProgressCardProps) {
  const completedSteps = draft.progress.lastCompletedStep;
  const totalSteps = 5;
  const completion = draft.progress.percentage;

  return (
    <section
      aria-label="Application progress"
      className="grid gap-5 rounded-2xl border border-slate-200 bg-gradient-to-br from-[#f3f9fb] to-white p-6 shadow-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-7"
    >
      <div className="min-w-0">
        <p className="text-[10px] font-extrabold uppercase tracking-[1.1px] text-[#116076]">
          Application workspace{eventName ? ` · ${eventName}` : ""}
        </p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Welcome back, {firstName}</h2>
        <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
          {draft.isDeadlinePassed
            ? "The application deadline for this event has passed. You can view your application in read-only mode."
            : draft.submittedAt
              ? "Your application has been received."
              : draft.hasSavedDraft
                ? "Your draft is saved. You can continue where you left off."
                : "Open the form to start your application."}
        </p>
        <Link
          href={draft.isDeadlinePassed ? "/gp-application/form?step=1" : draft.submittedAt && !draft.editableAfterSubmission ? "/gp-application/submitted" : "/gp-application/form?step=" + (draft.progress.nextStep ?? 1)}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#116076] transition hover:text-[#0b4455]"
        >
          {draft.isDeadlinePassed ? "View application" : draft.editableAfterSubmission ? "Edit application" : draft.submittedAt ? "View submission" : draft.hasSavedDraft ? "Continue application" : "Start application"}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="min-w-[190px] rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-[11px] text-slate-500">Application progress</p>
        <p className="mt-1 text-3xl font-bold leading-none text-[#116076]">{completion}%</p>
        <div
          role="progressbar"
          aria-label="Application completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completion}
          className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"
        >
          <div className="h-full rounded-full bg-[#2d9ab7] transition-[width]" style={{ width: `${completion}%` }} />
        </div>
        <p className="mt-2 text-[11px] text-slate-500">{completedSteps} of {totalSteps} steps finished</p>
      </div>
    </section>
  );
}
