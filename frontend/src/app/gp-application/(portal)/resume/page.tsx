"use client";

import { useGPPortal } from "@/components/gp-portal/GPPortalContext";
import { getEventName } from "@/components/gp-portal/types";
import { loadOverview } from "@/components/gp-portal/gpFormApi";
import PortalResource from "@/components/gp-portal/PortalResource";
import ResumeUpdate from "@/components/gp-portal/ResumeUpdate";

export default function ResumeUpdatePage() {
  const { application } = useGPPortal();
  return <PortalResource load={loadOverview}>{({ draft, status }) => {
    const choice = status.submitted ? status.optedIn : draft.steps[5].answers.publishOption;
    return <ResumeUpdate
      progress={status.submitted ? "submitted" : draft.hasSavedDraft ? "inProgress" : "notStarted"}
      nextStep={draft.progress.nextStep}
      percentage={draft.progress.percentage}
      eventName={application ? getEventName(application) : ""}
      firmName={application?.company || ""}
      databasePermission={choice === true || choice === "Yes" ? "optedIn" : choice === false || choice === "No" ? "optedOut" : "notChosen"}
      reference={status.reference}
      editable={draft.editableAfterSubmission}
      deadlinePassed={Boolean(draft.isDeadlinePassed)}
    />;
  }}</PortalResource>;
}
