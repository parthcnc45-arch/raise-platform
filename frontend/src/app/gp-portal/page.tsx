import type { Metadata } from "next";
import React from "react";
import GPApplicationEntry from "@/components/gp-portal/entry/GPApplicationEntry";

export const metadata: Metadata = {
  title: "GP Application Entry | RAISE Global",
  description: "Start a new RAISE application or continue an existing one using a secure email link.",
};

// GP-01: Application Entry
export default async function GPPortalEntryPage({ searchParams }: { searchParams: Promise<{ mode?: string | string[] }> }) {
  const { mode } = await searchParams;
  const initialMode = mode === "return" ? "return" : "new";
  return <GPApplicationEntry key={initialMode} initialMode={initialMode} />;
}
