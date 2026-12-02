"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import GPPortalLoader from "./GPPortalLoader";

export default function PortalResource<T>({ load, children }: {
  load: (signal: AbortSignal) => Promise<T>;
  children: (value: T) => ReactNode;
}) {
  const [result, setResult] = useState<{ value: T } | { error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(value => {
      if (!controller.signal.aborted) setResult({ value });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ error: error instanceof Error ? error.message : "Could not load your application." });
    });
    return () => controller.abort();
  }, [load, attempt]);
  if (!result) return <GPPortalLoader label="Loading your application…" />;
  if ("error" in result) return (
    <div className="space-y-3 p-6 text-sm">
      <p role="alert">{result.error}</p>
      <button type="button" className="text-blue-700 underline" onClick={() => { setResult(null); setAttempt(n => n + 1); }}>Try again</button>
      <Link className="ml-4 text-blue-700 underline" href="/gp-portal?mode=return">Get a sign-in link</Link>
    </div>
  );
  return children(result.value);
}
