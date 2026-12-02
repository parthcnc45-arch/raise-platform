import { API_BASE_URL, apiClient, getApiHeaders } from "@/utils/apiClient";
import type { FinalSubmissionData, PortfolioCompany, TrackRecordData, TrackRecordFund } from "./types";

export type FileKind = "deck" | "company_logo" | "headshot";
export const DECK_LIMIT_MIB = 20;
type Answers = Record<string, string>;
type Step = { answers: Answers };
export type Progress = { lastCompletedStep: number; nextStep: number | null; percentage: number };
export type Draft = {
  steps: {
    1: Step; 2: Step;
    3: { answers: Pick<TrackRecordData, "numberOfFunds" | "performanceOption" | "supplementalInfo">; funds: Omit<TrackRecordFund, "id">[] };
    4: { answers: Answers; portfolioCompanies: Omit<PortfolioCompany, "id">[] };
    5: { answers: Omit<FinalSubmissionData, "companyLogoName" | "headshotName" | "companyLogoUrl" | "headshotUrl"> };
  };
  hasSavedDraft: boolean;
  progress: Progress;
  editableAfterSubmission: boolean;
  isDeadlinePassed?: boolean;
  submittedAt: string | null;
  reference: string | null;
  files: Record<FileKind, { id: string; original_file_name: string } | null>;
};
export type SubmissionStatus = {
  submitted: boolean; reference: string | null; optedIn: boolean | null; qualification: string; publication: string;
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await apiClient("/gp-applications/session" + path, { cache: "no-store", ...options });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(body?.message || "Could not complete the request. Please try again.");
  return body.data as T;
}

export const loadDraft = (signal: AbortSignal) => request<Draft>("/draft", { signal });
export const loadSubmission = (signal?: AbortSignal) => request<SubmissionStatus>("/submission", { signal });
export async function loadOverview(signal: AbortSignal) {
  const [draft, status] = await Promise.all([loadDraft(signal), loadSubmission(signal)]);
  return { draft, status };
}
export const saveStep = (step: number, body: object) =>
  request<Progress>("/draft/steps/" + step, { method: "PUT", body: JSON.stringify(body) });
export const submitForm = () => request<{ reference: string }>("/submit", { method: "POST", body: "{}" });
export const signedFile = (kind: FileKind, signal?: AbortSignal) =>
  request<{ url: string }>("/files/" + kind, { signal });
export const deleteFile = (kind: FileKind) => request<void>("/files/" + kind, { method: "DELETE" });
export async function uploadFile(kind: FileKind, file: File, onProgress?: (percent: number) => void) {
  const deck = kind === "deck";
  const limit = deck ? DECK_LIMIT_MIB : 5;
  if (!file.size) throw new Error("This file is empty. Choose another file.");
  if (file.size > limit * 1024 * 1024) {
    throw new Error(`This file is too large. Choose ${deck ? "a PDF" : "an image"} of ${limit} MiB or smaller.`);
  }
  const mime = file.type || (deck && /\.pdf$/i.test(file.name) ? "application/pdf" : "");
  if (!(deck ? ["application/pdf"] : ["image/png", "image/jpeg", "image/webp"]).includes(mime)) {
    throw new Error(deck ? "Choose a PDF deck." : "Choose a PNG, JPEG or WebP image.");
  }
  const path = "/files/" + kind + "?name=" + encodeURIComponent(file.name);
  if (onProgress) {
    return new Promise<{ id: string; name: string }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.upload.onprogress = event => {
        if (event.lengthComputable) onProgress(Math.floor(100 * event.loaded / event.total));
      };
      xhr.upload.onload = () => onProgress(100);
      xhr.open("PUT", API_BASE_URL + "/gp-applications/session" + path);
      xhr.withCredentials = true;
      xhr.responseType = "json";
      getApiHeaders({ "Content-Type": mime }).forEach((value, key) => xhr.setRequestHeader(key, value));
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.success) resolve(xhr.response.data);
        else reject(new Error(xhr.response?.message || "Could not upload the deck. Please try again."));
      };
      xhr.onerror = xhr.onabort = () => reject(new Error("The deck upload was interrupted. Please try again."));
      xhr.send(file);
    });
  }
  return request<{ id: string; name: string }>(path, {
    method: "PUT", headers: { "Content-Type": mime }, body: file,
  });
}
