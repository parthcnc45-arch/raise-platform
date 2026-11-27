"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, usePathname } from "next/navigation";
import { apiClient } from "@/utils/apiClient";
import GPPortalHeader from "@/components/gp-portal/GPPortalHeader";
import GPPortalFooter from "@/components/gp-portal/GPPortalFooter";
import type { GPApplication } from "@/components/gp-portal/types";
import { getEventName } from "@/components/gp-portal/types";
import { GPPortalProvider } from "@/components/gp-portal/GPPortalContext";

function LoadingView() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50" role="status" aria-label="Loading application">
      <div className="h-8 w-8 animate-spin rounded-full border-3 border-blue-600 border-t-transparent" />
    </div>
  );
}

function GPPortalLayoutContent({ token, children }: { token: string; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [application, setApplication] = useState<GPApplication | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      router.replace("/");
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    const checkSession = () => apiClient("/gp-applications/session/check", {
      method: "POST",
      body: JSON.stringify({ token }),
      signal,
    });

    (async () => {
      try {
        // Reuse the session only if it belongs to the application in the link.
        let response = await checkSession();

        if (signal.aborted) return;
        if (response.status === 401 || response.status === 403) {
          response = await apiClient(`/gp-applications/view/${encodeURIComponent(token)}`, {
            method: "POST",
            signal,
          });

          if (signal.aborted) return;
          if (response.ok) {
            response = await checkSession();
          }
        }

        const data = await response.json().catch(() => null);
        if (signal.aborted) return;

        if (response.ok && data?.success && data.data) {
          setApplication(data.data);
        } else {
          setError(data?.message || "We could not open this application. Please try again.");
        }
      } catch {
        if (!signal.aborted) setError("We could not reach the server. Please try again.");
      }
    })();

    return () => controller.abort();
  }, [token, router]);

  const signOut = async () => {
    try {
      await apiClient("/gp-applications/session/logout", { method: "POST" });
    } catch {
      // Return to the portal entry even if the server cannot be reached.
    }
    router.replace("/gp-portal");
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center">
          <h1 className="text-xl font-semibold text-slate-900">Unable to open application</h1>
          <p role="alert" className="mt-2 text-sm text-slate-600">{error}</p>
          <Link href="/gp-portal" className="mt-5 inline-block text-sm font-semibold text-blue-600 hover:underline">
            Return to GP Portal
          </Link>
        </div>
      </div>
    );
  }

  if (!application) {
    return <LoadingView />;
  }

  const email = application.email || "";
  const firstName = application?.firstName || application?.first_name || "GP Partner";
  const fullName = [firstName, application?.lastName || application?.last_name || ""].filter(Boolean).join(" ");
  const activePage = pathname.includes("/form") ? "application" : "overview";

  return (
    <GPPortalProvider
      value={{
        token,
        email,
        application,
        setApplication,
        signOut,
        fullName,
      }}
    >
      <div className="min-h-screen bg-white text-slate-900 flex flex-col">
        <GPPortalHeader
          fullName={fullName}
          company={application?.company}
          eventName={getEventName(application)}
          token={token}
          activePage={activePage}
          onSignOut={signOut}
        />
        <main className="w-full flex-1">
          {children}
        </main>
        <GPPortalFooter />
      </div>
    </GPPortalProvider>
  );
}

export default function GPPortalLayout({ children }: { children: React.ReactNode }) {
  const { token } = useParams<{ token: string }>();

  return (
    <Suspense fallback={<LoadingView />}>
      <GPPortalLayoutContent key={token} token={token}>{children}</GPPortalLayoutContent>
    </Suspense>
  );
}

