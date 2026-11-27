import type { Metadata } from "next";
import React from "react";
import GPApplicationTable from "@/components/gp-applications/GPApplicationTable";
import CreateGPApplicationModal from "@/components/gp-applications/CreateGPApplicationModal";

export const metadata: Metadata = {
  title: "GP Applications | RAISE Platform",
  description: "Manage General Partner grant applications",
};

export default function ApplicationsPage() {
  return (
    <div className="flex flex-1 flex-col space-y-6">
      <section aria-labelledby="applications-title" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 id="applications-title" className="text-2xl font-bold tracking-tight text-slate-900">
            All Applications
          </h1>
          <p className="text-sm text-slate-500">
            Search, filter, and access every application in the selected event
          </p>
        </div>
        <CreateGPApplicationModal />
      </section>

      <GPApplicationTable />
    </div>
  );
}
