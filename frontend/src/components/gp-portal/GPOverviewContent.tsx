"use client";

import { Building2, LogOut, Mail, ShieldCheck, UserRound } from "lucide-react";
import type { GPApplication } from "./types";
import PortalResource from "./PortalResource";
import { loadOverview } from "./gpFormApi";
import ApplicationProgressCard from "./ApplicationProgressCard";

type GPOverviewContentProps = {
  application: GPApplication | null;
  email: string;
  onSignOut: () => void;
};

export default function GPOverviewContent({ application, email, onSignOut }: GPOverviewContentProps) {
  const firstName = application?.firstName || application?.first_name || "GP Partner";
  const lastName = application?.lastName || application?.last_name || "";
  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  const greetingName = application?.viewerRole === "collaborator" ? (email.split("@")[0] || firstName) : firstName;
  const eventRelation = Array.isArray(application?.events) ? application.events[0] : application?.events;
  const eventValue = application?.event;
  const event = application?.event_name || application?.eventName || eventRelation?.name || (Array.isArray(eventValue) ? eventValue[0]?.name : typeof eventValue === "object" ? eventValue?.name : eventValue && !/^[0-9a-f-]{32,}$/i.test(eventValue) ? eventValue : null);

  return (
    <PortalResource load={loadOverview}>
      {({ draft, status }) => (
        <>
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">RAISE Partner Workspace <span className="mx-1.5 text-slate-300">/</span> Overview</p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Application Overview</h1>
              <p className="mt-1 text-sm text-slate-500">Your firm application for the selected RAISE event.</p>
            </div>
            <button onClick={onSignOut} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:border-slate-300 hover:text-slate-900 lg:hidden"><LogOut className="h-4 w-4" /> Sign out</button>
            <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-600 shadow-sm sm:inline-flex"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Secure session</div>
          </header>

          <ApplicationProgressCard firstName={greetingName} eventName={event} draft={draft} />

          <section className="grid gap-3.5 sm:grid-cols-3">
            {[
              { label: "Application status", value: status.submitted ? (status.qualification === "qualified" ? "Qualified" : status.qualification === "not_qualified" ? "Not qualified" : "Under Evaluation") : draft.hasSavedDraft ? "In progress" : "Not started", note: status.submitted ? "Your application has been received." : "Complete the five application steps." },
              { label: "Event", value: event || "Event name unavailable", note: "Your GP application event" },
              { label: "Profile visibility", value: status.publication === "published" ? "Published" : "Not published", note: "RAISE controls publishing" },
            ].map(({ label, value, note }) => (
              <div key={label} className="min-w-0 rounded-[13px] border border-slate-200 bg-white px-[18px] py-4 shadow-sm">
                <p className="text-[10px] font-medium text-slate-500">{label}</p>
                <p className="mt-2 truncate text-sm font-bold text-slate-900">{value}</p>
                <p className="mt-1 text-[10px] leading-4 text-slate-400">{note}</p>
              </div>
            ))}
          </section>

          <section className="grid gap-6">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-4 sm:px-6"><h3 className="text-sm font-bold text-slate-900">Application overview</h3><p className="mt-1 text-xs text-slate-500">Registration details for your GP application</p></div>
              <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
                <div className="rounded-xl bg-slate-50 p-4"><div className="flex items-center gap-2 text-xs font-medium text-slate-500"><UserRound className="h-4 w-4 text-blue-600" /> Applicant</div><p className="mt-2 text-sm font-semibold text-slate-900">{fullName}</p></div>
                <div className="rounded-xl bg-slate-50 p-4"><div className="flex items-center gap-2 text-xs font-medium text-slate-500"><Building2 className="h-4 w-4 text-blue-600" /> Company / Firm</div><p className="mt-2 text-sm font-semibold text-slate-900">{application?.company || "—"}</p></div>
                <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><div className="flex items-center gap-2 text-xs font-medium text-slate-500"><Mail className="h-4 w-4 text-blue-600" /> Registered email</div><p className="mt-2 break-all text-sm font-semibold text-slate-900">{application?.email || email}</p></div>
              </div>
            </div>
          </section>
        </>
      )}
    </PortalResource>
  );
}
