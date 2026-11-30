"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/utils/apiClient";
import { verifyApplicationLink } from "@/components/gp-portal/verifyApplicationLink";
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

  const [application, setApplication] = useState<GPApplication | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      router.replace("/");
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;

    (async () => {
      try {
        const result = await verifyApplicationLink(token, signal);
        if (signal.aborted) return;
        if (result.ok) {
          setApplication(result.application);
        } else {
          setError(result.message);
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

  // A firm user signs in with their own email and has no name on record, so the email prefix is used.
  const isCollaborator = application.viewerRole === "collaborator";
  const email = (isCollaborator ? application.viewerEmail : application.email) || "";
  const firstName = isCollaborator
    ? email.split("@")[0] || "GP Partner"
    : application?.firstName || application?.first_name || "GP Partner";
  const fullName = isCollaborator
    ? firstName
    : [firstName, application?.lastName || application?.last_name || ""].filter(Boolean).join(" ");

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

