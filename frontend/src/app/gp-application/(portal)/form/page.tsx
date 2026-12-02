"use client";

import GPApplicationWizard from "@/components/gp-portal/GPApplicationWizard";
import { useGPPortal } from "@/components/gp-portal/GPPortalContext";
import { getEventName } from "@/components/gp-portal/types";

export default function GPApplicationFormPage() {
  const { application } = useGPPortal();
  return <GPApplicationWizard company={application?.company} eventName={getEventName(application)} />;
}

