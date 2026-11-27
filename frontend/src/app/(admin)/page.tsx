"use client";

import dynamic from "next/dynamic";
import styles from "./dashboard.module.css";

const Dashboard = dynamic(() => import("./Dashboard"), {
  ssr: false,
  loading: () => (
    <div className={styles.dashboard}>
      <div className={styles.loading} role="status" aria-label="Loading dashboard" aria-busy="true">
        <span className={styles.skeleton} aria-hidden="true" />
        <span className={styles.skeleton} aria-hidden="true" />
        <span className={styles.skeleton} aria-hidden="true" />
      </div>
    </div>
  ),
});

export default function DashboardPage() {
  return <Dashboard />;
}
