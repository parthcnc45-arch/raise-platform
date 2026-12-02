"use client";

import { useState, type FormEvent, useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import CompanyFocusStep from "./CompanyFocusStep";
import DeckTrackRecordStep, { emptyFund } from "./DeckTrackRecordStep";
import PortfolioHighlightsStep, { emptyPortfolioCompany } from "./PortfolioHighlightsStep";
import FinalSubmissionStep from "./FinalSubmissionStep";
import ProfilePreviewStep from "./ProfilePreviewStep";
import PortalResource from "./PortalResource";
import { deleteFile, loadDraft, loadSubmission, saveStep, signedFile, submitForm, uploadFile, type Draft, type FileKind } from "./gpFormApi";
import { CheckOption, joinEthnicities, parseEthnicities, sectionTitleCls, toList } from "./formUi";
import type { FinalSubmissionData, PortfolioCompany, TrackRecordData } from "./types";

type GPApplicationWizardProps = {
  company?: string;
  eventName?: string;
};

function profileTextErrors(profile: FinalSubmissionData) {
  const headlineWords = profile.headline.match(/\S+/g)?.length ?? 0;
  const summaryText = profile.executiveSummary
    .replace(/<\/?(?:p|div|br|li|ul|ol|blockquote)\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:nbsp|#0*160|#x0*a0);/gi, " ");
  const summaryWords = summaryText.match(/\S+/g)?.length ?? 0;
  return {
    headline: !headlineWords ? "Your headline is required." : headlineWords > 22 ? "Use 22 words or fewer for your headline." : "",
    executiveSummary: !summaryWords ? "Your executive summary is required." : summaryWords > 250 ? "Use 250 words or fewer for your executive summary." : "",
  };
}

const STEP_META = [
  { title: "Company Information", subtitle: "Tell RAISE who will represent your firm and provide the relevant background." },
  { title: "Company Focus & Strategy", subtitle: "Select investment stage, approach, thesis and geographic focus." },
  { title: "Deck & Track Record", subtitle: "Share your fundraising deck and your fund track record." },
  { title: "Portfolio Highlights", subtitle: "Highlight up to three of your most compelling portfolio companies." },
  { title: "Database Opt-In & Profile", subtitle: "Choose how your profile is shown and add your branding." },
] as const;

function withoutId<T extends { id: string }>(row: T) {
  const { id, ...fields } = row;
  void id;
  return fields;
}

export default function GPApplicationWizard(props: GPApplicationWizardProps) {
  const step = useSearchParams().get("step");
  return <PortalResource key={step} load={loadDraft}>{draft => <Wizard {...props} draft={draft} />}</PortalResource>;
}

function Wizard({ company, eventName, draft }: GPApplicationWizardProps & { draft: Draft }) {
  const router = useRouter();
  const pathname = usePathname();
  const stepParam = Number(useSearchParams().get("step"));
  const deadlinePassed = Boolean(draft.isDeadlinePassed);
  const locked = !deadlinePassed && Boolean(draft.submittedAt) && !draft.editableAfterSubmission;
  const allowed = deadlinePassed ? 5 : (draft.progress.nextStep ?? 5);
  const step = Number.isInteger(stepParam) && stepParam >= 1 && stepParam <= allowed ? stepParam : allowed;
  const currentStep = step - 1;
  const goToStep = (index: number) => router.push(`${pathname}?step=${index + 1}`, { scroll: false });
  useEffect(() => {
    if (locked) router.replace("/gp-application/submitted");
    else if (stepParam !== step) router.replace(`${pathname}?step=${step}`, { scroll: false });
  }, [locked, pathname, router, stepParam, step]);

  const [values, setValues] = useState<Record<string, string>>(() => ({ ...draft.steps[1].answers, ...draft.steps[2].answers }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const isBusy = busy !== null;
  const lock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [previewing, setPreviewing] = useState(false);
  const [errorScrollTick, setErrorScrollTick] = useState(0);
  useEffect(() => {
    if (errorScrollTick) document.querySelector<HTMLElement>("form .text-red-600")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [errorScrollTick]);

  const [trackRecord, setTrackRecord] = useState<TrackRecordData>(() => ({
    ...draft.steps[3].answers,
    performanceOption: draft.steps[3].answers.performanceOption || "Operating Firm",
    deckFileName: draft.files.deck?.original_file_name ?? "",
    funds: Array.from({ length: 10 }, (_, i) => ({ ...emptyFund(`fund-${i}`), ...draft.steps[3].funds[i] })),
  }));
  const [portfolioCompanies, setPortfolioCompanies] = useState<PortfolioCompany[]>(() =>
    Array.from({ length: 3 }, (_, i) => ({ ...emptyPortfolioCompany(`portfolio-${i}`), ...draft.steps[4].portfolioCompanies[i] }))
  );
  const [finalSubmission, setFinalSubmission] = useState<FinalSubmissionData>(() => ({
    ...draft.steps[5].answers, publishOption: draft.steps[5].answers.publishOption || "Yes",
    companyLogoName: draft.files.company_logo?.original_file_name ?? "", headshotName: draft.files.headshot?.original_file_name ?? "",
  }));
  const [images, setImages] = useState({ company_logo: draft.files.company_logo?.id, headshot: draft.files.headshot?.id });
  const [previewError, setPreviewError] = useState(false);
  const [deckUploadPercent, setDeckUploadPercent] = useState<number | null>(null);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  useEffect(() => {
    if (step !== 5 || locked) return;
    const controller = new AbortController();
    const { signal } = controller;
    for (const kind of ["company_logo", "headshot"] as const) {
      if (!images[kind]) continue;
      signedFile(kind, signal).then(({ url }) => {
        if (!signal.aborted) setFinalSubmission(current => ({ ...current, [kind === "company_logo" ? "companyLogoUrl" : "headshotUrl"]: url }));
      }).catch(() => { if (!signal.aborted) setPreviewError(true); });
    }
    return () => controller.abort();
  }, [step, images, previewAttempt, locked, previewing]);

  const run = async (label: string, action: () => Promise<void>, onError: (message: string) => void = setNotice) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(label);
    setNotice("");
    try { await action(); }
    catch (error) { if (mounted.current) onError(error instanceof Error ? error.message : "The request failed. Please try again."); }
    finally { lock.current = false; if (mounted.current) setBusy(null); }
  };

  const changeFile = (kind: FileKind, file?: File) => run(file ? "Uploading file…" : "Removing file…", async () => {
    const showProgress = kind === "deck" && file;
    if (showProgress) {
      setErrors(current => ({ ...current, deck: "" }));
      setDeckUploadPercent(0);
    }
    const result = file ? await uploadFile(kind, file, showProgress ? setDeckUploadPercent : undefined)
      .finally(() => { if (showProgress && mounted.current) setDeckUploadPercent(null); }) : undefined;
    if (!file) await deleteFile(kind);
    if (!mounted.current) return;
    if (kind === "deck") {
      setTrackRecord(current => ({ ...current, deckFileName: result?.name ?? "" }));
      setErrors(current => ({ ...current, deck: "" }));
    } else {
      const logo = kind === "company_logo";
      setPreviewError(false);
      setFinalSubmission(current => ({ ...current, [logo ? "companyLogoName" : "headshotName"]: result?.name ?? "", [logo ? "companyLogoUrl" : "headshotUrl"]: undefined }));
      setImages(current => ({ ...current, [kind]: result?.id }));
    }
  }, kind === "deck" ? message => setErrors(current => ({ ...current, deck: message })) : setNotice);

  const updateValue = (name: string, value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: "" }));
  };

  const selectedEthnicities = parseEthnicities(values.partnerEthnicities);

  const toggleEthnicity = (eth: string) => {
    let next: string[];
    if (selectedEthnicities.includes(eth)) {
      next = selectedEthnicities.filter((item) => item !== eth);
    } else {
      next = [...selectedEthnicities, eth];
    }
    updateValue("partnerEthnicities", joinEthnicities(next));
  };

  // Returns the validation errors of a single page without touching the UI state.
  const collectErrors = (step: number) => {
    const nextErrors: Record<string, string> = {};
    if (step === 0) {
      if (!values.firstName?.trim()) nextErrors.firstName = "First Name is required.";
      if (!values.lastName?.trim()) nextErrors.lastName = "Last Name is required.";
      if (!values.contactEmail?.trim()) nextErrors.contactEmail = "Email is required.";
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.contactEmail)) {
        nextErrors.contactEmail = "Enter a valid email address.";
      }
      if (!values.firmName?.trim()) nextErrors.firmName = "Company Name is required.";
      if (!values.presenterOption) nextErrors.presenterOption = "Presenter option choice is required.";
      if (!values.title?.trim()) nextErrors.title = "Title is required.";
      if (!values.headquarters?.trim()) nextErrors.headquarters = "Headquarters location is required.";
      if (!values.investorBackground) nextErrors.investorBackground = "Investment team background is required.";
      if (!values.partnerMen) nextErrors.partnerMen = "Team gender composition is required.";
      if (!values.partnerWomen) nextErrors.partnerWomen = "Team gender composition is required.";
      if (!values.partnerOtherGender) nextErrors.partnerOtherGender = "Team gender composition is required.";

      // Ownership groups must add up to 100% when any value is entered (matches the official form)
      const sumGroup = (keys: string[]) => {
        const raw = keys.map((k) => (values[k] || "").trim().replace("%", ""));
        if (raw.every((v) => v === "")) return 100;
        return raw.reduce((total, v) => total + (Number(v) || 0), 0);
      };
      if (sumGroup(["ownershipMen", "ownershipWomen", "ownershipOtherGender"]) !== 100) {
        nextErrors.ownershipMen = "Gender ownership must add up to 100%";
      }
      if (sumGroup(["ownershipWhite", "ownershipBipoc", "ownershipOtherRace"]) !== 100) {
        nextErrors.ownershipWhite = "Race and ethnicity ownership must add up to 100%";
      }
    }

    if (step === 1) {
      if (!values.investmentThesis) nextErrors.investmentThesis = "Selecting a thesis is required.";
      if (!values.hasGeoFocus) nextErrors.hasGeoFocus = "Specifying geographic focus is required.";
      if (!values.firstInvestmentYear) nextErrors.firstInvestmentYear = "First investment year is required.";
      if (!values.blindPoolFunds) nextErrors.blindPoolFunds = "Number of blind pool funds is required.";
      if (!values.spvs) nextErrors.spvs = "Number of SPVs is required.";
      if (!values.fundraisingTiming) nextErrors.fundraisingTiming = "Market status is required.";
      for (const key of ["serviceLegal", "serviceFundAdmin", "serviceTax", "serviceAudit", "serviceCompliance", "serviceInsurance"]) {
        if (!values[key]?.trim()) nextErrors[key] = "Please put a vendor's name, TBD, or Internal.";
      }
      const isThematic = values.investmentThesis === "Investment Theme";
      const themes = toList(values.thematicFocus);
      if (isThematic && (themes.length < 1 || themes.length > 4)) {
        nextErrors.thematicFocus = "Funds with an Investment Theme must select from 1-4 focus areas.";
      }
      if (isThematic && themes.includes("AI")) {
        if (!values.aiYear) nextErrors.aiYear = "When you started investing in AI is required.";
        if (!values.aiPercent) nextErrors.aiPercent = "Percentage of AI in your portfolio is required.";
      }
      if (values.fundraisingTiming === "In Market Now") {
        if (!values.minCheckSize) nextErrors.minCheckSize = "Min check size is required.";
        if (!values.expectedFinalClose) nextErrors.expectedFinalClose = "Estimated final close date required.";
      }
    }

    if (step === 2) {
      if (!trackRecord.deckFileName) nextErrors.deck = "All applications must contain a fundraising or marketing deck.";
      if (!trackRecord.numberOfFunds) nextErrors.numberOfFunds = "Your track record content selection is required.";
    }

    if (step === 4) {
      if (!finalSubmission.publishOption) {
        nextErrors.publishOption = "Emerging Manager Database choice is required.";
      }
      if (finalSubmission.publishOption === "Yes") {
        const textErrors = profileTextErrors(finalSubmission);
        if (textErrors.headline) nextErrors.headline = textErrors.headline;
        if (textErrors.executiveSummary) nextErrors.executiveSummary = textErrors.executiveSummary;
        if (!finalSubmission.shareDeck) nextErrors.shareDeck = "Deck share settings required.";
        if (!finalSubmission.allowPerformance) nextErrors.allowPerformance = "Fund performance visibility setting required.";
      }
    }
    return nextErrors;
  };

  const validateStep = () => {
    const nextErrors = collectErrors(currentStep);
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const persist = (complete: boolean) => {
    let answers: Record<string, string>;
    let rows: object = {};
    if (step === 1 || step === 2) {
      answers = Object.fromEntries(Object.keys(draft.steps[step].answers).map(key => [key, values[key] ?? ""]));
    } else if (step === 3) {
      const { performanceOption, numberOfFunds, supplementalInfo } = trackRecord;
      answers = { performanceOption, numberOfFunds, supplementalInfo };
      rows = { funds: trackRecord.funds.slice(0, Number(numberOfFunds) || 0).map(withoutId) };
    } else if (step === 4) {
      answers = {};
      const companies = portfolioCompanies.map(withoutId);
      // Keep positions up to the last populated highlight.
      const last = companies.reduce((end, row, i) => Object.values(row).some(v => v.trim()) ? i + 1 : end, 0);
      rows = { portfolioCompanies: companies.slice(0, last) };
    } else {
      const { publishOption, headline, executiveSummary, shareDeck, allowPerformance, showEmail } = finalSubmission;
      answers = publishOption === "No" ? { publishOption } : { publishOption, headline, executiveSummary, shareDeck, allowPerformance, showEmail };
    }
    return saveStep(step, { answers, complete, ...rows });
  };
  const submit = async () => {
    try {
      await submitForm();
    } catch (error) {
      // A submission can commit even if its response is lost.
      const status = await loadSubmission().catch(() => null);
      if (!status?.submitted || draft.submittedAt) throw error;
    }
    if (mounted.current) router.replace("/gp-application/submitted");
  };
  const handleNext = (e: FormEvent) => {
    e.preventDefault();
    if (deadlinePassed) {
      if (currentStep < 4) {
        goToStep(currentStep + 1);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }
    if (!validateStep()) { setErrorScrollTick(tick => tick + 1); return; }
    void run("", async () => {
      await persist(true);
      if (!mounted.current) return;
      if (step < 5) goToStep(currentStep + 1);
      else if (finalSubmission.publishOption === "Yes") setPreviewing(true);
      else await submit();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  const handleBack = () => {
    goToStep(Math.max(0, currentStep - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const displayCompany = (values.firmName || company || "CODEANDCORE").toUpperCase().replace(/\s+/g, "");

  if (locked || step !== stepParam) return <p role="status" className="p-6">Opening application…</p>;

  if (previewing) {
    return (
      <ProfilePreviewStep
        values={values}
        trackRecord={trackRecord}
        finalSubmission={finalSubmission}
        companyName={values.firmName || company || ""}
        contactName={`${values.firstName || ""} ${values.lastName || ""}`.trim()}
        onBack={() => {
          setPreviewing(false);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onSubmit={() => void run("Submitting…", submit)}
        submitting={isBusy}
        error={notice}
      />
    );
  }

  return (
    // zoom scales the whole form so it matches the dashboard container (max-w-5xl = 1024px): 853px x 1.2 = ~1024px
    <div
      style={{ zoom: 1.2 }}
      className="mx-auto w-full max-w-[853px] px-4 py-6 sm:px-6 md:py-8 font-sans text-[#333333]"
    >
      {/* Step header: where the person is, what this page is for, and overall progress */}
      <div className="mb-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#1F5FBF]">Step {currentStep + 1} of 5</p>
            <p className="mt-1 text-2xl font-bold leading-tight text-[#1B365D]">{STEP_META[currentStep].title}</p>
            <p className="mt-1 text-xs text-slate-500">{STEP_META[currentStep].subtitle}</p>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label="Application progress"
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={currentStep + 1}
          className="mt-4 grid grid-cols-5 gap-1.5"
        >
          {STEP_META.map((step, index) => (
            <span key={step.title} className={`h-1.5 rounded-full transition-colors ${index <= currentStep ? "bg-[#2d9ab7]" : "bg-slate-200"}`} />
          ))}
        </div>
      </div>

      {deadlinePassed && (
        <div role="status" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">
          <strong>Read-only mode:</strong> The application deadline for {eventName || "this event"} has passed. You can view your answers, but editing and submitting are disabled.
        </div>
      )}

      <form
        noValidate
        onSubmit={handleNext}
        className=""
      >
        <fieldset disabled={isBusy || deadlinePassed} inert={isBusy} className="min-w-0">
        {/* ==================== PAGE 1 OF 5 ==================== */}
        {currentStep === 0 && (
          <div className="space-y-5 [&>div]:rounded-2xl [&>div]:border [&>div]:border-slate-200 [&>div]:bg-white [&>div]:p-5 [&>div]:shadow-sm sm:[&>div]:p-6">
            {/* WELCOME SECTION */}
            <div>
              <h1 className={sectionTitleCls}>
                WELCOME {displayCompany}
              </h1>
              <p className="text-[#333333] text-xs leading-relaxed">
                Complete your {eventName || "RAISE"} application. Save for Later keeps an unfinished step so you can return to it.
              </p>
            </div>

            {/* PRESENTER OPTION */}
            <div>
              <h2 className={sectionTitleCls}>
                PRESENTER OPTION
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                <div className="md:col-span-8 text-[#333333] text-xs leading-relaxed">
                  If you are invited to attend RAISE, do you want to present your fund to the attending LPs on the
                  main stage at the event? Please note, space is limited and not everyone who applies can present.
                  The Limited Partner Selection Committee selects the presenters.
                </div>
                <div className="md:col-span-4 flex justify-start md:justify-end">
                  <select
                    value={values.presenterOption || ""}
                    onChange={(e) => updateValue("presenterOption", e.target.value)}
                    className="w-full md:w-64 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    <option value="">Please select...</option>
                    <option value="Yes">Yes - I want to present if selected</option>
                    <option value="No">No - Not this year</option>
                  </select>
                  {errors.presenterOption && (
                    <span className="mt-1 block text-right text-[11px] text-red-600">{errors.presenterOption}</span>
                  )}
                </div>
              </div>
            </div>

            {/* REFERRED BY */}
            <div>
              <h2 className={sectionTitleCls}>
                REFERRED BY
              </h2>
              <p className="text-[#333333] text-xs leading-relaxed mb-2">
                If you were referred to RAISE by another member of the RAISE community, please let the Selection
                Committee know who referred you by listing their name and email below.
              </p>
              <input
                type="text"
                value={values.referredBy || ""}
                onChange={(e) => updateValue("referredBy", e.target.value)}
                className="w-full h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>

            {/* PRIMARY CONTACT */}
            <div>
              <h2 className={sectionTitleCls}>
                PRIMARY CONTACT
              </h2>
              <p className="text-[#333333] text-xs leading-relaxed mb-3">
                Owing to space constraints, only one partner from each fund can attend the RAISE event. This partner
                will be listed as the attendee, included in the Emerging Manager Database (if you opt-in), and designated
                as the Presenter (if selected). Please provide the following details for the partner from your firm to be listed.
              </p>

              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center">
                  <label className="w-44 text-[13px] font-semibold text-slate-700 shrink-0">First Name:</label>
                  <input
                    type="text"
                    value={values.firstName || ""}
                    onChange={(e) => updateValue("firstName", e.target.value)}
                    className="w-full sm:w-72 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  {errors.firstName && (
                    <span className="basis-full text-[11px] text-red-600 sm:pl-44">{errors.firstName}</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center">
                  <label className="w-44 text-[13px] font-semibold text-slate-700 shrink-0">Last Name:</label>
                  <input
                    type="text"
                    value={values.lastName || ""}
                    onChange={(e) => updateValue("lastName", e.target.value)}
                    className="w-full sm:w-72 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  {errors.lastName && (
                    <span className="basis-full text-[11px] text-red-600 sm:pl-44">{errors.lastName}</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center">
                  <label className="w-44 text-[13px] font-semibold text-slate-700 shrink-0">Title:</label>
                  <input
                    type="text"
                    value={values.title || ""}
                    onChange={(e) => updateValue("title", e.target.value)}
                    className="w-full sm:w-72 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  {errors.title && <span className="basis-full text-[11px] text-red-600 sm:pl-44">{errors.title}</span>}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center">
                  <label className="w-44 text-[13px] font-semibold text-slate-700 shrink-0">Email Address:</label>
                  <input
                    type="email"
                    value={values.contactEmail || ""}
                    onChange={(e) => updateValue("contactEmail", e.target.value)}
                    className="w-full sm:w-72 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  {errors.contactEmail && (
                    <span className="basis-full text-[11px] text-red-600 sm:pl-44">{errors.contactEmail}</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center">
                  <label className="w-44 text-[13px] font-semibold text-slate-700 shrink-0">LinkedIn Page URL:</label>
                  <input
                    type="url"
                    value={values.linkedinUrl || ""}
                    onChange={(e) => updateValue("linkedinUrl", e.target.value)}
                    className="w-full sm:w-72 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
              </div>
            </div>

            {/* COMPANY INFO */}
            <div>
              <h2 className={sectionTitleCls}>
                COMPANY INFO
              </h2>

              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center">
                  <label className="w-44 text-[13px] font-semibold text-slate-700 shrink-0">Company Name:</label>
                  <input
                    type="text"
                    value={values.firmName || ""}
                    onChange={(e) => updateValue("firmName", e.target.value)}
                    className="w-full sm:w-72 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  {errors.firmName && (
                    <span className="basis-full text-[11px] text-red-600 sm:pl-44">{errors.firmName}</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center">
                  <label className="w-44 text-[13px] font-semibold text-slate-700 shrink-0">Company Website:</label>
                  <input
                    type="url"
                    value={values.website || ""}
                    onChange={(e) => updateValue("website", e.target.value)}
                    className="w-full sm:w-72 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start">
                  <div className="w-44 shrink-0">
                    <label className="block text-[13px] font-semibold text-slate-700">Headquarters Location:</label>
                    <span className="text-[10px] text-gray-500 block leading-tight">(type then select from list)</span>
                  </div>
                  <input
                    type="text"
                    placeholder="Enter a location..."
                    value={values.headquarters || ""}
                    onChange={(e) => updateValue("headquarters", e.target.value)}
                    className="w-full sm:w-72 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  {errors.headquarters && <span className="basis-full text-[11px] text-red-600 sm:pl-44">{errors.headquarters}</span>}
                </div>
              </div>
            </div>

            {/* INVESTING PARTNERS */}
            <div>
              <h2 className={sectionTitleCls}>
                INVESTING PARTNERS
              </h2>

              <div className="space-y-3 mb-5">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2">
                  <label className="text-xs text-gray-800 sm:max-w-md">
                    How would you characterize the background of your investing partners?
                  </label>
                  <select
                    value={values.investorBackground || ""}
                    onChange={(e) => updateValue("investorBackground", e.target.value)}
                    className="w-full sm:w-64 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    <option value="">Please select...</option>
                    <option value="Experienced venture capitalists">Experienced venture capitalists</option>
                    <option value="Experienced operators or entrepreneurs">Experienced operators or entrepreneurs</option>
                    <option value="A combination of operators and venture capitalists">A combination of operators and venture capitalists</option>
                    <option value="Prior Angel investors">Angel investors raising a blind pool</option>
                    <option value="Other">Other</option>
                  </select>
                  {errors.investorBackground && (
                    <span className="basis-full text-right text-[11px] text-red-600">{errors.investorBackground}</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2">
                  <label className="text-xs text-gray-800">
                    How many investing partners are men?
                  </label>
                  <select
                    value={values.partnerMen || ""}
                    onChange={(e) => updateValue("partnerMen", e.target.value)}
                    className="w-full sm:w-64 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    <option value="">Please select...</option>
                    {["0", "1", "2", "3", "4", "5", "6+"].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                  {errors.partnerMen && (
                    <span className="basis-full text-right text-[11px] text-red-600">{errors.partnerMen}</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2">
                  <label className="text-xs text-gray-800">
                    How many investing partners are women?
                  </label>
                  <select
                    value={values.partnerWomen || ""}
                    onChange={(e) => updateValue("partnerWomen", e.target.value)}
                    className="w-full sm:w-64 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    <option value="">Please select...</option>
                    {["0", "1", "2", "3", "4", "5", "6+"].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                  {errors.partnerWomen && (
                    <span className="basis-full text-right text-[11px] text-red-600">{errors.partnerWomen}</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2">
                  <label className="text-xs text-gray-800">
                    How many investing partners are another gender identity?
                  </label>
                  <select
                    value={values.partnerOtherGender || ""}
                    onChange={(e) => updateValue("partnerOtherGender", e.target.value)}
                    className="w-full sm:w-64 h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    <option value="">Please select...</option>
                    {["0", "1", "2", "3", "4", "5", "6+"].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                  {errors.partnerOtherGender && (
                    <span className="basis-full text-right text-[11px] text-red-600">{errors.partnerOtherGender}</span>
                  )}
                </div>
              </div>


              {/* Racial and ethnic identities checkboxes */}
              <div className="mb-5">
                <p className="text-xs text-gray-800 mb-2">
                  Please share the racial and ethnic identities of your investing partners.{" "}
                  <span className="text-[10px] text-gray-500">(check all that apply)</span>
                </p>
                <div className="space-y-3">
                  <CheckOption checked={selectedEthnicities.includes("White")} onChange={() => toggleEthnicity("White")}>
                    White
                  </CheckOption>

                  {/* BIPOC with its sub-groups, kept together in one panel */}
                  <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <CheckOption strong checked={selectedEthnicities.includes("BIPOC")} onChange={() => toggleEthnicity("BIPOC")}>
                      BIPOC
                    </CheckOption>
                    <div className="grid grid-cols-1 gap-2 border-l-2 border-[#2d9ab7]/30 pl-3 sm:grid-cols-2">
                      {[
                        "Black or African American",
                        "American Indian or Native Alaskan",
                        "Middle Eastern or North African",
                        "Asian or Asian American",
                        "Hispanic, Latinx, or Spanish Origin",
                        "Native Hawaiian or Pacific Islander",
                      ].map((eth) => (
                        <CheckOption key={eth} checked={selectedEthnicities.includes(eth)} onChange={() => toggleEthnicity(eth)}>
                          {eth}
                        </CheckOption>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <CheckOption checked={selectedEthnicities.includes("Another race or ethnicity not listed above")} onChange={() => toggleEthnicity("Another race or ethnicity not listed above")}>
                      Another race or ethnicity not listed above
                    </CheckOption>
                    <CheckOption
                      checked={selectedEthnicities.includes("I prefer not to answer this question")}
                      onChange={() => toggleEthnicity("I prefer not to answer this question")}
                    >
                      I prefer not to answer this question
                    </CheckOption>
                  </div>
                </div>
              </div>

              {/* Ownership percentage */}
              <div className="mb-6">
                <p className="text-xs text-gray-800 mb-2">
                  What percentage of your firm (based on total AUM) is owned by:{" "}
                  <span className="text-[#1F5FBF] cursor-pointer hover:underline">[who can see this?]</span>
                </p>
                <div className="space-y-2 pl-1">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={values.ownershipMen || ""}
                        onChange={(e) => updateValue("ownershipMen", e.target.value)}
                        className="w-16 h-11 text-sm text-center border border-slate-300 rounded-lg px-2 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                      />
                      <span className="text-xs text-gray-700">%</span>
                    </div>
                    <label className="text-xs text-gray-800">Men</label>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={values.ownershipWomen || ""}
                        onChange={(e) => updateValue("ownershipWomen", e.target.value)}
                        className="w-16 h-11 text-sm text-center border border-slate-300 rounded-lg px-2 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                      />
                      <span className="text-xs text-gray-700">%</span>
                    </div>
                    <label className="text-xs text-gray-800">Women</label>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={values.ownershipOtherGender || ""}
                        onChange={(e) => updateValue("ownershipOtherGender", e.target.value)}
                        className="w-16 h-11 text-sm text-center border border-slate-300 rounded-lg px-2 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                      />
                      <span className="text-xs text-gray-700">%</span>
                    </div>
                    <label className="text-xs text-gray-800">Other gender identity</label>
                  </div>
                </div>
              </div>

              {errors.ownershipMen && (
                <p className="text-[11px] text-red-600 -mt-4 mb-4">{errors.ownershipMen}</p>
              )}

              {/* Ownership percentage by race / ethnicity */}
              <div className="mb-6">
                <p className="text-xs text-gray-800 mb-2">
                  What percentage of your firm (based on total AUM) is owned by:{" "}
                  <span className="text-[#1F5FBF] cursor-pointer hover:underline">[who can see this?]</span>
                </p>
                <div className="space-y-2 pl-1">
                  {[
                    { key: "ownershipWhite", label: "White" },
                    { key: "ownershipBipoc", label: "BIPOC (based on categories above)" },
                    { key: "ownershipOtherRace", label: "Other racial or ethnic group" },
                  ].map((row) => (
                    <div key={row.key} className="flex items-center gap-3">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={values[row.key] || ""}
                          onChange={(e) => updateValue(row.key, e.target.value)}
                          className="w-16 h-11 text-sm text-center border border-slate-300 rounded-lg px-2 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500"
                        />
                        <span className="text-xs text-gray-700">%</span>
                      </div>
                      <label className="text-xs text-gray-800">{row.label}</label>
                    </div>
                  ))}
                </div>
              </div>

              {errors.ownershipWhite && (
                <p className="text-[11px] text-red-600 -mt-4 mb-4">{errors.ownershipWhite}</p>
              )}

              {/* Team also includes */}
              <div className="mb-6">
                <p className="text-xs text-gray-800 mb-2">
                  My team also includes:{" "}
                  <span className="text-[10px] text-gray-500">(check all that apply)</span>
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {["Military Veterans", "LGBTQ+"].map((item) => {
                    const selected = (values.teamAlsoIncludes || "").split(",").filter(Boolean);
                    return (
                      <CheckOption
                        key={item}
                        checked={selected.includes(item)}
                        onChange={() =>
                          updateValue(
                            "teamAlsoIncludes",
                            (selected.includes(item) ? selected.filter((x) => x !== item) : [...selected, item]).join(",")
                          )
                        }
                      >
                        {item}
                      </CheckOption>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== PAGE 2 OF 5 ==================== */}
        {currentStep === 1 && (
          <CompanyFocusStep values={values} errors={errors} onChange={updateValue} />
        )}

        {/* ==================== PAGE 3 OF 5 ==================== */}
        {currentStep === 2 && (
          <DeckTrackRecordStep
            uploadPercent={deckUploadPercent}
            value={trackRecord}
            onChange={(next) => {
              setTrackRecord(next);
              setErrors((current) => ({
                ...current,
                deck: next.deckFileName ? "" : current.deck,
                numberOfFunds: next.numberOfFunds ? "" : current.numberOfFunds,
              }));
            }}
            onFileChange={file => void changeFile("deck", file)}
            onViewDeck={() => {
              const tab = window.open("about:blank", "_blank");
              if (!tab) { setNotice("Allow the browser to open the deck in a new tab."); return; }
              tab.opener = null;
              void run("Opening deck…", async () => {
                try { const { url } = await signedFile("deck"); tab.location.replace(url); }
                catch (error) { tab.close(); throw error; }
              });
            }}
            deckError={errors.deck}
            countError={errors.numberOfFunds}
          />
        )}

        {/* ==================== PAGE 4 OF 5 ==================== */}
        {currentStep === 3 && (
          <PortfolioHighlightsStep companies={portfolioCompanies} onChange={setPortfolioCompanies} />
        )}

        {/* ==================== PAGE 5 OF 5 ==================== */}
        {currentStep === 4 && (
          <FinalSubmissionStep
            onFileChange={changeFile}
            value={finalSubmission}
            onChange={(next) => {
              setFinalSubmission(next);
              const textErrors = profileTextErrors(next);
              setErrors((current) => ({
                ...current,
                publishOption: next.publishOption ? "" : current.publishOption,
                headline: current.headline && textErrors.headline,
                executiveSummary: current.executiveSummary && textErrors.executiveSummary,
                shareDeck: next.shareDeck ? "" : current.shareDeck,
                allowPerformance: next.allowPerformance ? "" : current.allowPerformance,
              }));
            }}
            companyName={values.firmName || company || ""}
            contactName={`${values.firstName || ""} ${values.lastName || ""}`.trim()}
            errors={errors}
          />
        )}

        {previewError && step === 5 && <p className="mt-3 text-sm" role="status">Could not load the image preview. <button type="button" className="underline" onClick={() => { setPreviewError(false); setPreviewAttempt(n => n + 1); }}>Retry preview</button></p>}
        </fieldset>
        {/* ==================== BOTTOM ACTION BUTTONS ==================== */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            {currentStep > 0 && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleBack}
                className="mr-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                Back
              </button>
            )}
            {!deadlinePassed && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void run("Saving…", async () => {
                  await persist(false);
                  if (mounted.current) router.push("/gp-application/overview");
                })}
                className="hover:bg-slate-200 rounded-lg border border-slate-300 bg-slate-100 px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 shadow-sm"
              >
                Save for Later
              </button>
            )}
          </div>

          <div>
            {deadlinePassed ? (
              currentStep < 4 ? (
                <button
                  type="submit"
                  disabled={isBusy}
                  className="rounded-lg bg-[#2d9ab7] px-7 py-2.5 text-xs font-semibold uppercase tracking-wide text-white shadow-sm transition hover:bg-[#258399] focus:outline-none focus:ring-2 focus:ring-[#2d9ab7]/40"
                >
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => router.push("/gp-application/overview")}
                  className="rounded-lg bg-[#2d9ab7] px-7 py-2.5 text-xs font-semibold uppercase tracking-wide text-white shadow-sm transition hover:bg-[#258399] focus:outline-none focus:ring-2 focus:ring-[#2d9ab7]/40"
                >
                  Back to Overview
                </button>
              )
            ) : (
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-lg bg-[#2d9ab7] px-7 py-2.5 text-xs font-semibold uppercase tracking-wide text-white shadow-sm transition hover:bg-[#258399] focus:outline-none focus:ring-2 focus:ring-[#2d9ab7]/40"
              >
                {currentStep < 4
                  ? "Save & Continue"
                  : finalSubmission.publishOption === "Yes"
                    ? "Preview Profile"
                    : "Submit Application"}
              </button>
            )}
          </div>
        </div>
        {busy && <p role="status" className="mt-3 text-sm text-slate-600">{busy}</p>}
        {notice && <p role="alert" className="mt-3 text-sm text-red-700">{notice}</p>}
      </form>
    </div>
  );
}
