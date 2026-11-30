"use client";

import React from "react";
import { useRouter } from "next/navigation";
import GPApplicationWizard from "@/components/gp-portal/GPApplicationWizard";
import { useGPPortal } from "@/components/gp-portal/GPPortalContext";
import { getEventName } from "@/components/gp-portal/types";

export default function GPApplicationFormPage() {
  const { application, email, token } = useGPPortal();
  const router = useRouter();
  // The form belongs to the application owner, even when a firm user is signed in.
  const ownerName = [application?.firstName || application?.first_name, application?.lastName || application?.last_name]
    .filter(Boolean)
    .join(" ");

  return (
    <GPApplicationWizard
      applicantName={ownerName}
      company={application?.company}
      eventName={getEventName(application)}
      email={application?.email || email}
      onGoDashboard={() => router.push(`/gp-application/overview/${token}`)}
    />
  );
}

