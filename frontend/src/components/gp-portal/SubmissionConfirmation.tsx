"use client";

import Link from "next/link";
import { Check, CircleAlert, CircleX } from "lucide-react";

export type SubmissionState = "submitted" | "private" | "already" | "failed" | "notSubmitted" | "unavailable";

type SubmissionConfirmationProps = {
  state: SubmissionState;
  reference?: string | null;
  qualification?: string;
  publication?: string;
  firmName?: string;
  eventName?: string;
  // failed: retry the submission and go back to the preview
  onRetry?: () => void;
  retrying?: boolean;
  onBack?: () => void;
};

const CONTENT: Record<SubmissionState, { title: string; body: string }> = {
  submitted: {
    title: "Application submitted",
    body: "RAISE has received your application for review. This does not mean you have been qualified or selected.",
  },
  private: {
    title: "Application submitted · not published",
    body: "Your application is available for internal review. The GP has declined LP publication.",
  },
  already: {
    title: "Application already submitted",
    body: "RAISE has already received this application. Avoid creating a duplicate.",
  },
  failed: {
    title: "Submission was not completed",
    body: "An error prevented submission. Please return to the application and try again when available.",
  },
  unavailable: {
    title: "Application was not submitted",
    body: "Application submission is currently unavailable. Your answers have not been saved and will be lost when you leave or refresh this page.",
  },
  notSubmitted: {
    title: "Application not submitted yet",
    body: "The application has not been submitted. Go to the application preview and complete the final submission.",
  },
};

const STEPS = [
  { title: "Submission reference", text: "Keep the reference on this page for any questions about your application." },
  { title: "RAISE reviews your application", text: "Qualification is controlled by the RAISE team." },
  { title: "Publication is separate", text: "If eligible and opted in, RAISE may publish the profile to the LP Portal." },
];

const QUALIFICATION_LABELS: Record<string, string> = {
  not_decided: "Not decided",
  qualified: "Qualified",
  not_qualified: "Not qualified",
};
const PUBLICATION_LABELS: Record<string, string> = {
  not_published: "Not published",
  published: "Published",
};

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
const cardTitle =
  "mb-4 flex items-center gap-2.5 border-b border-slate-200 pb-3 text-[13px] font-bold uppercase tracking-wider text-[#1B365D] before:h-4 before:w-1 before:rounded-full before:bg-[#2d9ab7] before:content-['']";

// Submission outcome page (GP-14): confirms that the application was received, without suggesting qualification.
export default function SubmissionConfirmation({
  state,
  reference,
  qualification = "not_decided",
  publication = "not_published",
  firmName,
  eventName,
  onRetry,
  retrying = false,
  onBack,
}: SubmissionConfirmationProps) {
  const content = CONTENT[state];
  const isFailure = state === "failed";
  const isUnavailable = state === "unavailable";
  const isNotSubmitted = state === "notSubmitted";
  const received = state === "submitted" || state === "private" || state === "already";

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header>
        <p className="text-[10px] font-extrabold uppercase tracking-[1.1px] text-[#116076]">Submission outcome</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Submission Confirmation</h1>
        <p className="mt-1 text-sm text-slate-500">Confirm that the GP application was received, without suggesting qualification.</p>
      </header>

      {/* Outcome */}
      <section className={`${card} text-center`} aria-live="polite">
        <span
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg ${
            isFailure ? "bg-rose-500" : isNotSubmitted || isUnavailable ? "bg-amber-500" : "bg-emerald-500"
          }`}
        >
          {isFailure ? <CircleX className="h-7 w-7" aria-hidden="true" /> : isNotSubmitted || isUnavailable ? <CircleAlert className="h-7 w-7" aria-hidden="true" /> : <Check className="h-7 w-7" strokeWidth={3} aria-hidden="true" />}
        </span>
        <h2 className="mt-4 text-xl font-bold text-[#1B365D] sm:text-2xl">{content.title}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600">{content.body}</p>

        {received && (firmName || eventName) && (
          <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-slate-500">
            Thank you for your submission, <strong className="text-[#1B365D]">{firmName}</strong>. The Selection Committee
            will review your profile for {eventName || "the event"}.
          </p>
        )}

        {received && reference && (
          <p className="mx-auto mt-5 inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
            Application reference <strong className="text-sm tracking-wide text-slate-900">{reference}</strong>
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {isFailure && (
            <>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  disabled={retrying}
                  className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Back to preview
                </button>
              )}
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  disabled={retrying}
                  className="rounded-lg bg-[#2d9ab7] px-6 py-2.5 text-xs font-semibold uppercase tracking-wide text-white shadow-sm transition hover:bg-[#258399] disabled:opacity-60"
                >
                  {retrying ? "Submitting…" : "Retry submission"}
                </button>
              )}
            </>
          )}
          {isUnavailable && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              Back to application
            </button>
          )}
          {isNotSubmitted && (
            <Link
              href="/gp-application/form?step=5"
              className="rounded-lg bg-[#2d9ab7] px-6 py-2.5 text-xs font-semibold uppercase tracking-wide text-white shadow-sm transition hover:bg-[#258399]"
            >
              Go to final submission
            </Link>
          )}
          {received && (
            <Link
              href="/gp-application/overview"
              className="rounded-lg bg-[#2d9ab7] px-6 py-2.5 text-xs font-semibold uppercase tracking-wide text-white shadow-sm transition hover:bg-[#258399]"
            >
              Go to Overview
            </Link>
          )}
        </div>
      </section>

      {received && (
        <>
          <section className={card}>
            <h2 className={cardTitle}>What happens next?</h2>
            <ol className="divide-y divide-slate-100">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex items-start gap-4 py-3 first:pt-0 last:pb-0">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#ebf6f8] text-xs font-bold text-[#116076]">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-slate-900">{step.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={card}>
            <h2 className={cardTitle}>Your application status</h2>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                ["Application progress", "Submitted"],
                ["Qualification", QUALIFICATION_LABELS[qualification] || "Not decided"],
                ["LP publication", PUBLICATION_LABELS[publication] || "Not published"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                  <dt className="text-[11px] font-semibold text-slate-500">{label}</dt>
                  <dd className="mt-1 text-sm font-bold text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </>
      )}
    </div>
  );
}
