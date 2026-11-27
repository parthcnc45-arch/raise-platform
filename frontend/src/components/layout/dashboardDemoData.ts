type Progress = "Started" | "In Progress" | "Submitted";
type Qualification = "New" | "Pending Review" | "Qualified" | "Not Qualified";
type Consent = "Undecided" | "Opted In" | "Opted Out";
type Publication = "Published" | "Unpublished" | "Sync Issue";

type SampleRecord = [
  id: string,
  company: string,
  fund: string,
  firstName: string,
  lastName: string,
  progress: Progress,
  qualification: Qualification,
  consent: Consent,
  attending: boolean,
  publication: Publication,
];

const sampleRecords: SampleRecord[] = [
  ["RG-26001", "Arbor Seed Partners", "Arbor Seed I", "Avery", "Brooks", "Submitted", "Qualified", "Opted In", true, "Published"],
  ["RG-26002", "Beacon Capital", "Beacon Opportunity Fund", "Jordan", "Lee", "Submitted", "Qualified", "Opted In", false, "Unpublished"],
  ["RG-26003", "Cedar Ridge Ventures", "Cedar Ridge Growth", "Taylor", "Morgan", "Submitted", "Pending Review", "Undecided", false, "Unpublished"],
  ["RG-26004", "Delta North Fund", "Delta North I", "Morgan", "Patel", "Submitted", "Not Qualified", "Opted Out", false, "Unpublished"],
  ["RG-26005", "Horizon Innovation", "Horizon Frontier Fund", "Riley", "Chen", "Submitted", "Qualified", "Opted Out", true, "Unpublished"],
  ["RG-26006", "Northstar Impact", "Northstar Impact I", "Quinn", "Davis", "Submitted", "Pending Review", "Opted In", false, "Unpublished"],
  ["RG-26007", "Radius Ventures", "Radius II", "Alex", "Rivera", "In Progress", "New", "Undecided", false, "Unpublished"],
  ["RG-26008", "Flux Capital", "Flux Venture Fund", "Sam", "Parker", "Started", "New", "Undecided", false, "Unpublished"],
  ["RG-26009", "Summit Harbor", "Summit Harbor I", "Casey", "Wong", "Submitted", "Qualified", "Opted In", false, "Sync Issue"],
  ["RG-26010", "Fieldstone Ventures", "Fieldstone Seed II", "Jamie", "Reed", "Submitted", "Qualified", "Opted In", true, "Unpublished"],
  ["RG-26011", "Accel Forge", "Accel Forge Fund", "Devon", "Singh", "Submitted", "Qualified", "Opted In", false, "Published"],
  ["RG-26012", "Coalesce Partners", "Coalesce I", "Cameron", "Smith", "Submitted", "Not Qualified", "Opted In", false, "Unpublished"],
  ["RG-26013", "Worldbridge Capital", "Worldbridge Ventures", "Peyton", "James", "In Progress", "New", "Opted Out", false, "Unpublished"],
  ["RG-26014", "Windward Ventures", "Windward Early Stage", "Harper", "Mills", "Submitted", "Pending Review", "Opted In", false, "Unpublished"],
  ["RG-26015", "Vertex Seed Fund", "Vertex Seed III", "Skyler", "Brown", "Submitted", "Qualified", "Opted In", false, "Unpublished"],
  ["RG-26016", "Orbit Ventures", "Orbit I", "Drew", "Hall", "In Progress", "New", "Undecided", false, "Unpublished"],
  ["RG-25001", "Meridian LATAM", "Meridian Growth", "Emery", "Lopez", "Submitted", "Qualified", "Opted In", true, "Published"],
  ["RG-25002", "Andean Frontier", "Andean Frontier I", "Robin", "Kim", "Submitted", "Not Qualified", "Opted Out", false, "Unpublished"],
];

export const demoApplications = sampleRecords.map(
  ([id, company, fund, firstName, lastName, progress, qualification, consent, attending, publication]) => ({
    id,
    company,
    fund,
    contact: `${firstName} ${lastName}`,
    email: `${firstName}.${lastName}@example.com`.toLowerCase(),
    event: id.startsWith("RG-25") ? "2025 LATAM" : "2026 Global Summit",
    progress,
    qualification,
    consent,
    attending,
    publication,
  }),
);

export type DemoApplication = (typeof demoApplications)[number];
