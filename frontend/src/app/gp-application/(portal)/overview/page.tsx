"use client";

import GPOverviewContent from "@/components/gp-portal/GPOverviewContent";
import { useGPPortal } from "@/components/gp-portal/GPPortalContext";

export default function ApplicationOverviewPage() {
  const { application, email, signOut } = useGPPortal();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <GPOverviewContent
        application={application}
        email={email}
        onSignOut={signOut}
      />
    </div>
  );
}
