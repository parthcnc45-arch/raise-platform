"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Info } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { useDashboardDemoEvent } from "@/components/layout/DashboardDemoEvent";
import { demoApplications, type DemoApplication } from "@/components/layout/dashboardDemoData";
import styles from "./dashboard.module.css";

const metrics = [
  { label: "Started", field: "progress", description: "Applications just created", color: "#205bec" },
  { label: "In Progress", field: "progress", description: "Not yet submitted", color: "#bd901a" },
  { label: "Submitted", field: "progress", description: "Completed applications", color: "#215be9" },
  { label: "Qualified", field: "qualification", description: "Initial qualification complete", color: "#109a74" },
  { label: "Not Qualified", field: "qualification", description: "Retained, excluded from LP publishing", color: "#ce4c61" },
  { label: "Opted In", field: "consent", description: "LP publishing consent", color: "#109a74" },
  { label: "Opted Out", field: "consent", description: "Do not publish to LPs", color: "#ae7389" },
  { label: "Attending RAISE", field: "attending", description: "Tagged for current event", color: "#805ce4" },
] as const;

const publicationNote = "Publishing requires qualification, GP opt-in, and a separate Admin action.";

const pillTones: Record<string, string> = {
  Submitted: styles.blue,
  "Opted In": styles.blue,
  Qualified: styles.green,
  "Not Qualified": styles.red,
  "Opted Out": styles.red,
  "In Progress": styles.amber,
  "Pending Review": styles.amber,
  Undecided: styles.amber,
};

function StatusPill({ value }: { value: string }) {
  return <span className={`${styles.pill} ${pillTones[value] ?? ""}`}>{value}</span>;
}

type Filter = { title: string; match: (application: DemoApplication) => boolean };
type Dialog = { title: string; text: string } | { application: DemoApplication };

const allApplications: Filter = { title: "All applications", match: () => true };

export default function Dashboard() {
  const { demoEvent } = useDashboardDemoEvent();
  const [selection, setSelection] = useState<{ event: string; filter: Filter } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const applicationSection = useRef<HTMLElement>(null);
  const applications = demoApplications.filter((record) => record.event === demoEvent);
  const filter = selection?.event === demoEvent ? selection.filter : null;
  const rows = filter ? applications.filter(filter.match) : applications.slice(0, 7);

  function showApplications(nextFilter = allApplications) {
    setSelection({ event: demoEvent, filter: nextFilter });
    applicationSection.current?.scrollIntoView({ block: "nearest" });
  }

  function showInfo(title: string, text: string) {
    setDialog({ title, text });
  }

  const attention = [
    {
      title: "Awaiting qualification",
      match: (record: DemoApplication) => record.progress === "Submitted" && ["Pending Review", "New"].includes(record.qualification),
      action: "Review now",
    },
    {
      title: "Eligible to publish / retry",
      match: (record: DemoApplication) => record.qualification === "Qualified" && record.consent === "Opted In" && record.publication !== "Published",
      action: "Open publishing",
    },
    {
      title: "Unfinished applications",
      match: (record: DemoApplication) => record.progress !== "Submitted",
      action: "Show incomplete",
    },
  ];

  const quickOperations = [
    { label: "Review applications", run: () => showApplications() },
    { label: "Qualify a fund", run: () => showApplications(attention[0]) },
    { label: "Import status IDs", run: () => showInfo("Bulk operations", "The bulk import screen is outside this dashboard preview.") },
    { label: "End-of-cycle LPSC assignments", run: () => showInfo("LPSC assignments", "The committee assignment screen is outside this dashboard preview.") },
    { label: "Publish to LP Portal", run: () => showApplications(attention[1]) },
    { label: "Export reports", run: () => showInfo("Reports & Exports", "The reporting screen is outside this dashboard preview.") },
  ];

  const detail = dialog && "application" in dialog ? dialog.application : null;

  return (
    <div className={styles.dashboard}>
      <section aria-labelledby="dashboard-title" className={styles.hero}>
        <div>
          <h1 id="dashboard-title">Admin Dashboard</h1>
          <p>Application activity and high-priority operational work</p>
        </div>
        <div className={styles.row}>
          <Link href="/applications" className={styles.button}>View applications</Link>
          <button type="button" className={styles.button} onClick={quickOperations[2].run}>Bulk operations</button>
        </div>
      </section>

      <section aria-label="Application metrics" className={styles.metrics}>
        {metrics.map(({ label, field, description, color }) => {
          const match = (record: DemoApplication) => field === "attending" ? record.attending : record[field] === label;
          return (
            <Link href="/applications" className={styles.metric} key={label}>
              <span className={styles.metricLabel}><span className={styles.dot} style={{ backgroundColor: color }} />{label}</span>
              <strong>{applications.filter(match).length}</strong>
              <span className={styles.metricDescription}>{description} &nbsp; &rarr;</span>
            </Link>
          );
        })}
      </section>

      <div className={styles.columns}>
        <div className={styles.stack}>
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>Applications needing attention</h2>
                <p>Recommended operational shortcuts, based on current sample states</p>
              </div>
              <button type="button" className={styles.infoButton} onClick={() => showInfo("Applications needing attention", "Choose a shortcut to review matching sample applications for the selected event.")} aria-label="About the attention shortcuts">
                <Info size={14} />
              </button>
            </div>
            <div className={styles.attention}>
              {attention.map((item) => (
                <div key={item.title} className={styles.highlight}>
                  <h3>{item.title}</h3>
                  <strong>{applications.filter(item.match).length}</strong>
                  <button type="button" className={styles.softButton} onClick={() => showApplications(item)}>{item.action}</button>
                </div>
              ))}
            </div>
          </section>

          <section className={styles.panel} ref={applicationSection}>
            <div className={styles.panelHeader}>
              <h2>{filter?.title ?? "Recent applications"}</h2>
              {filter ? (
                <button type="button" className={styles.textButton} onClick={() => setSelection(null)}>Back to recent</button>
              ) : (
                <Link href="/applications" className={styles.textButton}>View all &rarr;</Link>
              )}
            </div>
            <div className={styles.tableWrap}>
              <table>
                <thead>
                  <tr>
                    {["Firm / fund", "Primary contact", "Progress", "Qualification", "LP consent", "Action"].map((heading) => <th scope="col" key={heading}>{heading}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && <tr><td colSpan={6}>No matching applications for this event.</td></tr>}
                  {rows.map((application) => (
                    <tr key={application.id}>
                      <td>
                        <button type="button" className={styles.textButton} onClick={() => setDialog({ application })}>{application.company}</button>
                        <div className={styles.secondaryText}>{application.id} &middot; {application.fund}</div>
                      </td>
                      <td>{application.contact}<div className={styles.secondaryText}>{application.email}</div></td>
                      <td><StatusPill value={application.progress} /></td>
                      <td><StatusPill value={application.qualification} /></td>
                      <td><StatusPill value={application.consent} /></td>
                      <td>
                        <button type="button" className={styles.smallButton} onClick={() => setDialog({ application })} aria-label={`Open ${application.company}`}>Open &rarr;</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className={styles.stack}>
          <section className={styles.panel}>
            <div className={styles.panelHeader}><h2>Quick operations</h2></div>
            <div className={styles.operations}>
              {quickOperations.map(({ label, run }) => (
                <button type="button" key={label} className={styles.button} onClick={run}>{label} &rarr;</button>
              ))}
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Publication snapshot</h2>
              <button type="button" className={styles.infoButton} onClick={() => showInfo("Publication snapshot", publicationNote)} aria-label="About the publication snapshot">
                <Info size={14} />
              </button>
            </div>
            <div className={styles.snapshot}>
              <dl>
                {(["Published", "Unpublished", "Sync Issue"] as const).map((status) => {
                  const count = applications.filter((record) => record.publication === status).length;
                  return (
                    <div key={status}>
                      <dt>{status === "Sync Issue" ? "Sync issues" : status}</dt>
                      <dd><StatusPill value={`${count} ${count === 1 ? "fund" : "funds"}`} /></dd>
                    </div>
                  );
                })}
              </dl>
              <p>{publicationNote}</p>
            </div>
          </section>
        </div>
      </div>

      {dialog && (
        <Modal isOpen onClose={() => setDialog(null)} title={"title" in dialog ? dialog.title : detail?.company} description={detail ? `${detail.id} · ${detail.fund}` : undefined}>
          {"text" in dialog && <p className="text-sm text-slate-600">{dialog.text}</p>}
          {detail && (
            <dl className={styles.detail}>
              {[
                ["Event", detail.event], ["Primary contact", detail.contact], ["Email", detail.email],
                ["Progress", detail.progress], ["Qualification", detail.qualification], ["LP consent", detail.consent],
                ["Attendance", detail.attending ? "Attending RAISE" : "Not marked"], ["Publication", detail.publication],
              ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          )}
        </Modal>
      )}
    </div>
  );
}
