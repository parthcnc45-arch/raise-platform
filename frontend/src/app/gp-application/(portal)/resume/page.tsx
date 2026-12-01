"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/utils/apiClient";
import { useGPPortal } from "@/components/gp-portal/GPPortalContext";
import { getEventName } from "@/components/gp-portal/types";
import ResumeUpdate, { type DatabasePermission, type ResumeProgress } from "@/components/gp-portal/ResumeUpdate";

type SubmissionStatus = { submitted: boolean; reference: string | null; optedIn: boolean | null };
type Loaded = { status: SubmissionStatus } | { error: string };

type DraftSummary = { exists: boolean; publishOption: "" | "Yes" | "No"; permissionsComplete: boolean };

// Reads the draft that the application form saves in this browser ("Save for Later"). Nothing is written here.
const readDraftSummary = (): DraftSummary => {
  const empty: DraftSummary = { exists: false, publishOption: "", permissionsComplete: false };
  if (typeof window === "undefined") return empty;
  try {
    const saved = window.localStorage.getItem("gp_app_draft");
    if (!saved) return empty;
    const parsed = JSON.parse(saved);
    const final = parsed?.finalSubmission ?? {};
    return {
      exists: true,
      publishOption: final.publishOption === "Yes" || final.publishOption === "No" ? final.publishOption : "",
      permissionsComplete: Boolean(final.shareDeck) && Boolean(final.allowPerformance),
    };
  } catch {
    return empty;
  }
};

// Resume & Update Application (GP-16). It only uses what already exists: the signed-in application, the submission
// status from the server, and the draft saved in this browser.
export default function ResumeUpdatePage() {
  const { application } = useGPPortal();
  const [draft] = useState<DraftSummary>(readDraftSummary);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiClient("/gp-applications/session/submission", { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        return response.ok && body?.success ? ({ status: body.data } as Loaded) : ({ error: body?.message || "We could not load your application status." } as Loaded);
      })
      .catch(() => ({ error: "We could not reach the server. Please try again." }) as Loaded)
      .then((result) => {
        if (!controller.signal.aborted) setLoaded(result);
      });
    return () => controller.abort();
  }, [attempt]);

  if (!loaded) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-label="Loading application status">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-blue-600 border-t-transparent" />
      </div>
    );
  }

  if ("error" in loaded) {
    return (
      <div className="mx-auto w-full max-w-md space-y-3 px-4 py-12 text-center">
        <p role="alert" className="text-sm text-slate-600">{loaded.error}</p>
        <button
          type="button"
          onClick={() => {
            setLoaded(null);
            setAttempt((current) => current + 1);
          }}
          className="rounded-lg bg-[#2d9ab7] px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-white hover:bg-[#258399]"
        >
          Try again
        </button>
      </div>
    );
  }

  const { status } = loaded;
  const progress: ResumeProgress = status.submitted ? "submitted" : draft.exists ? "inProgress" : "notStarted";

  // After submitting, the server's answer is the truth; before that, the draft shows the choice made so far.
  const databasePermission: DatabasePermission = status.submitted
    ? status.optedIn === true ? "optedIn" : status.optedIn === false ? "optedOut" : "notChosen"
    : draft.publishOption === "Yes" ? "optedIn" : draft.publishOption === "No" ? "optedOut" : "notChosen";

  return (
    <ResumeUpdate
      progress={progress}
      eventName={application ? getEventName(application) : ""}
      firmName={application?.company || ""}
      databasePermission={databasePermission}
      permissionsIncomplete={!status.submitted && draft.publishOption === "Yes" && !draft.permissionsComplete}
      reference={status.reference}
    />
  );
}
