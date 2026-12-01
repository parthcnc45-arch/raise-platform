"use client";

import Link from "next/link";

export type ResumeProgress = "notStarted" | "submitted";
export type DatabasePermission = "optedIn" | "optedOut" | "notChosen";

type ResumeUpdateProps = {
  progress: ResumeProgress;
  eventName: string;
  firmName: string;
  databasePermission: DatabasePermission;
  reference?: string | null;
};

const HERO: Record<ResumeProgress, { title: string; text: string; badge: string }> = {
  notStarted: {
    title: "Start your application",
    text: "Application answers are not saved. Complete the form in one visit; leaving or refreshing the page clears your answers.",
    badge: "Not Started",
  },
  submitted: {
    title: "Submitted",
    text: "RAISE has received your application. Contact RAISE for any corrections.",
    badge: "Submitted",
  },
};

const PROGRESS_LABELS: Record<ResumeProgress, string> = {
  notStarted: "Not Started",
  submitted: "Submitted",
};

const PERMISSION_LABELS: Record<DatabasePermission, string> = {
  optedIn: "Opted In",
  optedOut: "Opted Out",
  notChosen: "Not chosen yet",
};

const CHANGES: Array<[string, string]> = [
  [
    "Application answers",
    "GP applicants may edit their submitted answers until the event application closing date. After closing, they must contact RAISE.",
  ],
  [
    "LP publication permission",
    "Permitted changes before closing automatically sync to an already published LP profile; withdrawing LP publication consent removes the profile. After closing, contact RAISE.",
  ],
  ["Firm ownership", "RAISE Admin controls owner transfer."],
];

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
const cardTitle =
  "mb-4 flex items-center gap-2.5 border-b border-slate-200 pb-3 text-[13px] font-bold uppercase tracking-wider text-[#1B365D] before:h-4 before:w-1 before:rounded-full before:bg-[#2d9ab7] before:content-['']";
const primaryLink =
  "inline-flex items-center rounded-lg bg-[#2d9ab7] px-6 py-2.5 text-xs font-semibold uppercase tracking-wide text-white shadow-sm transition hover:bg-[#258399]";
const secondaryLink =
  "inline-flex items-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-700 shadow-sm transition hover:bg-slate-50";

// Resume & Update Application (GP-16): one place for a returning GP to see where the application stands.
export default function ResumeUpdate({
  progress,
  eventName,
  firmName,
  databasePermission,
  reference,
}: ResumeUpdateProps) {
  const hero = HERO[progress];
  const submitted = progress === "submitted";

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header>
        <p className="text-[10px] font-extrabold uppercase tracking-[1.1px] text-[#116076]">Save and resume</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Resume &amp; Update Application</h1>
        <p className="mt-1 text-sm text-slate-500">A single place for a returning GP to understand the current application state.</p>
      </header>

      {/* Where the application stands */}
      <section className={`${card} bg-gradient-to-br from-[#f3f9fb] to-white`} aria-live="polite">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-xl">
            <p className="text-[10px] font-extrabold uppercase tracking-[1.1px] text-[#116076]">Returning to your application</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#1B365D]">{hero.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{hero.text}</p>
            {submitted && reference && (
              <p className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500">
                Application reference <strong className="text-slate-900">{reference}</strong>
              </p>
            )}
          </div>
          <span
            className={`rounded-xl border px-4 py-2 text-sm font-bold ${
              submitted ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-[#cfe3e8] bg-white text-[#116076]"
            }`}
          >
            {hero.badge}
          </span>
        </div>
      </section>

      {/* Application activity */}
      <section className={card}>
        <h2 className={cardTitle}>Application Activity</h2>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            ["Selected event", eventName || "—"],
            ["Firm", firmName || "—"],
            ["Application progress", PROGRESS_LABELS[progress]],
            ["Database permission", PERMISSION_LABELS[databasePermission]],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <dt className="text-[11px] font-semibold text-slate-500">{label}</dt>
              <dd className="mt-1 text-sm font-bold text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Application form</h3>
            <p className="mt-1 text-xs text-slate-500">Form answers are kept only while the form page remains open.</p>
          </div>
          {!submitted && (
            <Link href="/gp-application/form?step=1" className={primaryLink}>
              Start application →
            </Link>
          )}
        </div>
      </section>

      {/* What can still change */}
      <section className={card}>
        <h2 className={cardTitle}>After Submission: What May Change?</h2>
        <dl className="divide-y divide-slate-100">
          {CHANGES.map(([title, text]) => (
            <div key={title} className="grid grid-cols-1 gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[200px_1fr] sm:gap-6">
              <dt className="text-[13px] font-bold text-slate-900">{title}</dt>
              <dd className="text-xs leading-relaxed text-slate-500">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* LP database consent */}
      <section className={card}>
        <h2 className={cardTitle}>Need to update LP database consent?</h2>
        <p className="text-sm leading-relaxed text-slate-600">
          Open the permission section to review your independent opt-in and sharing choices. After the event closing date,
          ask RAISE staff to make changes.
        </p>
        <div className="mt-4">
          <Link href="/gp-application/form?step=5" className={secondaryLink}>
            Review permissions →
          </Link>
        </div>
      </section>
    </div>
  );
}
