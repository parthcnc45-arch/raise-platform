import type { Metadata } from "next";
import ApplicationsClient from "./ApplicationsClient";

export const metadata: Metadata = {
  title: "GP Applications | RAISE Platform",
  description: "Search, filter, and access every application in the selected event",
};

export default function ApplicationsPage() {
  return <ApplicationsClient />;
}
