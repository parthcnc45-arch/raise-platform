"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Modal from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import { useDashboardDemoEvent } from "@/components/layout/DashboardDemoEvent";
import { demoApplications, type DemoApplication } from "@/components/layout/dashboardDemoData";
import styles from "../dashboard.module.css";

const pillTones: Record<string, string> = {
  Submitted: "border-[#cde8ee] bg-[#ebf6f8] text-[#116076]",
  "Opted In": "border-[#cde8ee] bg-[#ebf6f8] text-[#116076]",
  Attending: "border-[#cde8ee] bg-[#ebf6f8] text-[#116076]",
  Qualified: styles.green,
  Published: styles.green,
  "Not Qualified": styles.red,
  "Opted Out": styles.red,
  "Sync Issue": styles.red,
  "In Progress": styles.amber,
  "Pending Review": styles.amber,
  Undecided: styles.amber,
};

function StatusPill({ value }: { value: string }) {
  return <span className={`${styles.pill} ${pillTones[value] ?? ""}`}>{value}</span>;
}

type Filters = {
  q: string;
  progress: string;
  qualification: string;
  consent: string;
  publication: string;
  attending: string;
};

const emptyFilters: Filters = {
  q: "",
  progress: "",
  qualification: "",
  consent: "",
  publication: "",
  attending: "",
};

const ITEMS_PER_PAGE = 10;

type Dialog = { title: string; text: string } | { application: DemoApplication };

export default function ApplicationsClient() {
  const { demoEvent } = useDashboardDemoEvent();
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [currentPage, setCurrentPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const eventApps = useMemo(
    () => demoApplications.filter((record) => record.event === demoEvent),
    [demoEvent],
  );

  const filtered = useMemo(() => {
    const term = filters.q.trim().toLowerCase();
    return eventApps.filter((app) => {
      if (
        term &&
        ![app.company, app.fund, app.id, app.contact, app.email]
          .join(" ")
          .toLowerCase()
          .includes(term)
      ) {
        return false;
      }
      if (filters.progress && app.progress !== filters.progress) return false;
      if (filters.qualification && app.qualification !== filters.qualification) return false;
      if (filters.consent && app.consent !== filters.consent) return false;
      if (filters.publication && app.publication !== filters.publication) return false;
      if (filters.attending === "true" && !app.attending) return false;
      if (filters.attending === "false" && app.attending) return false;
      return true;
    });
  }, [eventApps, filters]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters, demoEvent]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filtered.slice(start, start + ITEMS_PER_PAGE);
  }, [filtered, currentPage]);

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    setFilters((prev) => ({ ...prev, q: searchInput }));
  };

  const clearFilters = () => {
    setSearchInput("");
    setFilters(emptyFilters);
  };

  const exportCsv = () => {
    const headers = [
      "Application ID",
      "Company",
      "Fund",
      "Event",
      "Primary Contact",
      "Email",
      "Progress",
      "Qualification",
      "LP Consent",
      "Attending RAISE",
      "LP Publication",
    ];
    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const rows = filtered.map((app) =>
      [
        app.id,
        app.company,
        app.fund,
        app.event,
        app.contact,
        app.email,
        app.progress,
        app.qualification,
        app.consent,
        app.attending ? "Attending" : "Not marked",
        app.publication,
      ]
        .map(escapeCell)
        .join(","),
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${demoEvent.toLowerCase().replace(/\s+/g, "-")}-applications.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const detail = dialog && "application" in dialog ? dialog.application : null;

  return (
    <div className={styles.dashboard}>
      <section aria-labelledby="applications-title" className={styles.hero}>
        <div>
          <h1 id="applications-title">All Applications</h1>
          <p>Search, filter, and access every application in the selected event</p>
        </div>
        <div className={styles.row}>
          <button type="button" className={styles.button} onClick={exportCsv}>
            Export CSV
          </button>
          <button
            type="button"
            className="inline-flex min-h-[37px] items-center justify-center rounded-[9px] bg-[#2d9ab7] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#258399]"
            onClick={() =>
              setDialog({
                title: "Bulk update IDs",
                text: "The bulk import and status update screen is outside this All Applications preview.",
              })
            }
          >
            Bulk update IDs
          </button>
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2>Find applications</h2>
          <span className={styles.pill}>
            {filtered.length} matching / {eventApps.length} event records
          </span>
        </div>

        <div className="space-y-4 p-[19px]">
          <form onSubmit={handleSearch} className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
            <div className="md:col-span-4">
              <label htmlFor="app-search" className="mb-1.5 block text-[11px] font-bold text-[#354965]">
                Company, fund, email, or application ID
              </label>
              <input
                id="app-search"
                type="text"
                value={searchInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchInput(val);
                  setFilters((prev) => ({ ...prev, q: val }));
                }}
                placeholder="Search applications..."
                className="h-[38px] w-full rounded-[9px] border border-[#dce5f2] bg-white px-3 text-xs text-[#131f38] outline-none placeholder:text-[#8294b0] focus:border-[#2d9ab7]"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="filter-progress" className="mb-1.5 block text-[11px] font-bold text-[#354965]">
                Progress
              </label>
              <select
                id="filter-progress"
                value={filters.progress}
                onChange={(e) => setFilters((prev) => ({ ...prev, progress: e.target.value }))}
                className="h-[38px] w-full rounded-[9px] border border-[#dce5f2] bg-white px-2.5 text-xs text-[#131f38] outline-none focus:border-[#2d9ab7]"
              >
                <option value="">All</option>
                <option value="Started">Started</option>
                <option value="In Progress">In Progress</option>
                <option value="Submitted">Submitted</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="filter-qualification" className="mb-1.5 block text-[11px] font-bold text-[#354965]">
                Qualification
              </label>
              <select
                id="filter-qualification"
                value={filters.qualification}
                onChange={(e) => setFilters((prev) => ({ ...prev, qualification: e.target.value }))}
                className="h-[38px] w-full rounded-[9px] border border-[#dce5f2] bg-white px-2.5 text-xs text-[#131f38] outline-none focus:border-[#2d9ab7]"
              >
                <option value="">All</option>
                <option value="New">New</option>
                <option value="Pending Review">Pending Review</option>
                <option value="Qualified">Qualified</option>
                <option value="Not Qualified">Not Qualified</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="filter-consent" className="mb-1.5 block text-[11px] font-bold text-[#354965]">
                LP consent
              </label>
              <select
                id="filter-consent"
                value={filters.consent}
                onChange={(e) => setFilters((prev) => ({ ...prev, consent: e.target.value }))}
                className="h-[38px] w-full rounded-[9px] border border-[#dce5f2] bg-white px-2.5 text-xs text-[#131f38] outline-none focus:border-[#2d9ab7]"
              >
                <option value="">All</option>
                <option value="Undecided">Undecided</option>
                <option value="Opted In">Opted In</option>
                <option value="Opted Out">Opted Out</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="inline-flex h-[38px] w-full items-center justify-center rounded-[9px] bg-[#2d9ab7] px-4 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#258399]"
              >
                Search
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
            <div className="md:col-span-5">
              <label htmlFor="filter-publication" className="mb-1.5 block text-[11px] font-bold text-[#354965]">
                LP publication
              </label>
              <select
                id="filter-publication"
                value={filters.publication}
                onChange={(e) => setFilters((prev) => ({ ...prev, publication: e.target.value }))}
                className="h-[38px] w-full rounded-[9px] border border-[#dce5f2] bg-white px-2.5 text-xs text-[#131f38] outline-none focus:border-[#2d9ab7]"
              >
                <option value="">All</option>
                <option value="Published">Published</option>
                <option value="Unpublished">Unpublished</option>
                <option value="Sync Issue">Sync Issue</option>
              </select>
            </div>

            <div className="md:col-span-5">
              <label htmlFor="filter-attending" className="mb-1.5 block text-[11px] font-bold text-[#354965]">
                Attending RAISE
              </label>
              <select
                id="filter-attending"
                value={filters.attending}
                onChange={(e) => setFilters((prev) => ({ ...prev, attending: e.target.value }))}
                className="h-[38px] w-full rounded-[9px] border border-[#dce5f2] bg-white px-2.5 text-xs text-[#131f38] outline-none focus:border-[#2d9ab7]"
              >
                <option value="">All</option>
                <option value="true">Attending</option>
                <option value="false">Not marked</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={clearFilters}
                className={`${styles.button} w-full`}
              >
                Clear filters
              </button>
            </div>
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table>
            <thead>
              <tr>
                {[
                  "Firm & event",
                  "Primary contact",
                  "Progress",
                  "Qualification",
                  "LP consent",
                  "Attending",
                  "Publication",
                  "Action",
                ].map((heading) => (
                  <th scope="col" key={heading}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center">
                    <div className="font-bold text-[#131f38]">No matching applications</div>
                    <p className="mt-1 text-xs text-[#627593]">
                      Try clearing your search or status filters.
                    </p>
                  </td>
                </tr>
              ) : (
                paginated.map((application) => (
                  <tr key={application.id}>
                    <td>
                      <button
                        type="button"
                        className="text-left font-bold text-[#258399] hover:underline"
                        onClick={() => setDialog({ application })}
                      >
                        {application.company}
                      </button>
                      <div className={styles.secondaryText}>
                        {application.id} &middot; {application.fund}
                      </div>
                    </td>
                    <td>
                      {application.contact}
                      <div className={styles.secondaryText}>{application.email}</div>
                    </td>
                    <td>
                      <StatusPill value={application.progress} />
                    </td>
                    <td>
                      <StatusPill value={application.qualification} />
                    </td>
                    <td>
                      <StatusPill value={application.consent} />
                    </td>
                    <td>
                      <StatusPill value={application.attending ? "Attending" : "Not marked"} />
                    </td>
                    <td>
                      <StatusPill value={application.publication} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className={styles.smallButton}
                        onClick={() => setDialog({ application })}
                        aria-label={`Open ${application.company}`}
                      >
                        Open &rarr;
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalRecords={filtered.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
          />
        )}
      </section>

      {dialog && (
        <Modal
          isOpen
          onClose={() => setDialog(null)}
          title={"title" in dialog ? dialog.title : detail?.company}
          description={detail ? `${detail.id} · ${detail.fund}` : undefined}
        >
          {"text" in dialog && <p className="text-sm text-slate-600">{dialog.text}</p>}
          {detail && (
            <dl className={styles.detail}>
              {[
                ["Event", detail.event],
                ["Primary contact", detail.contact],
                ["Email", detail.email],
                ["Progress", detail.progress],
                ["Qualification", detail.qualification],
                ["LP consent", detail.consent],
                ["Attendance", detail.attending ? "Attending RAISE" : "Not marked"],
                ["Publication", detail.publication],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </Modal>
      )}
    </div>
  );
}
