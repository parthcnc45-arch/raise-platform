import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import EventTable from "@/components/events/EventTable";

export const metadata: Metadata = {
  title: "Event Management | RAISE Platform",
  description: "Manage RAISE event cycles",
};

export default function EventsPage() {
  return (
    <div className="flex flex-1 flex-col space-y-6">
      <section aria-labelledby="event-management-title" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 id="event-management-title" className="text-2xl font-bold tracking-tight text-slate-900">
            Event Management
          </h1>
          <p className="text-sm text-slate-500">
            Manage event cycles and set application deadlines.
          </p>
        </div>
        <Link
          href="/applications"
          className="inline-flex shrink-0 items-center justify-center self-start rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50 sm:self-center"
        >
          View applications
        </Link>
      </section>
      <EventTable />
    </div>
  );
}
