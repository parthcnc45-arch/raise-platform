export type GPApplication = {
  id?: string;
  firstName?: string;
  lastName?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  company?: string;
  event_id?: string;
  event_name?: string | null;
  event_end_date?: string | null;
  is_deadline_passed?: boolean;
  eventName?: string;
  event?: string | { name?: string } | Array<{ name?: string }>;
  events?: { name?: string } | Array<{ name?: string }>;
  created_at?: string;
  createdAt?: string;
  // Who is signed in: the application owner or a firm user (collaborator).
  viewerRole?: "owner" | "collaborator";
  viewerEmail?: string;
};

export type TrackRecordFund = {
  id: string;
  name: string;
  type: string;
  vintage: string;
  asOf: string;
  size: string;
  called: string;
  dpi: string;
  rvpi: string;
  netIrr: string;
};

export type TrackRecordData = {
  deckFileName: string;
  performanceOption: "" | "Operating Firm" | "First Time Fund";
  numberOfFunds: string;
  funds: TrackRecordFund[];
  supplementalInfo: string;
};

export type PortfolioCompany = {
  id: string;
  companyName: string;
  website: string;
  stage: string;
  status: string;
  firstInvestmentYear: string;
  firstInvestmentAmount: string;
  initialOwnership: string;
  totalInvested: string;
  currentOwnership: string;
  boardSeat: string;
  comment: string;
};

export type FinalSubmissionData = {
  publishOption: "" | "Yes" | "No";
  companyLogoName: string;
  // Short-lived preview URLs issued by the authenticated file endpoint.
  companyLogoUrl?: string;
  headshotName: string;
  headshotUrl?: string;
  headline: string;
  executiveSummary: string;
  shareDeck: "" | "Yes" | "No";
  // Permissions from the GP-12 wireframe. They are only asked when the profile is published to the database.
  allowPerformance: "" | "Yes" | "No";
  // Optional until the client confirms the scope (change mark CH-13).
  showEmail: "" | "Yes" | "No";
};

// Resolves the event name from the different shapes the API can return it in.
export function getEventName(application: GPApplication | null | undefined): string {
  if (!application) return "";
  const relation = Array.isArray(application.events) ? application.events[0] : application.events;
  const value = application.event;
  const fromEvent = Array.isArray(value)
    ? value[0]?.name
    : value && typeof value === "object"
      ? value.name
      : typeof value === "string" && !/^[0-9a-f-]{32,}$/i.test(value)
        ? value
        : undefined;
  return application.event_name || application.eventName || relation?.name || fromEvent || "";
}
