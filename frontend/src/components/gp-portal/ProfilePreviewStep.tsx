"use client";

import { useState } from "react";
import { CheckOption, FieldError, toList, parseEthnicities } from "./formUi";
import { richContentCls, sanitizeHtml } from "./RichTextEditor";
import type { FinalSubmissionData, TrackRecordData } from "./types";

type ProfilePreviewStepProps = {
  values: Record<string, string>;
  trackRecord: TrackRecordData;
  finalSubmission: FinalSubmissionData;
  companyName: string;
  contactName: string;
  onBack: () => void;
  onSubmit: () => void;
  // True while the submission request is running: the button is disabled so a double click cannot submit twice.
  submitting?: boolean;
};

const FUND_TYPE_LABELS: Record<string, string> = {
  "Current BP": "Current firm blind pool",
  "Current SPV": "Current firm SPV",
  "Prior BP": "Prior firm blind pool",
  "Prior SPV": "Prior firm SPV",
  Angel: "Angel investment",
};

type Row = [label: string, value: string];

const formatCapital = (raw: string) => {
  const n = Number(raw);
  return raw && !Number.isNaN(n) ? `$${n.toFixed(1)}M USD` : "";
};

const formatMillions = (raw: string) => {
  const n = Number(raw);
  return raw && !Number.isNaN(n) ? `$${n}M USD` : "";
};

export default function ProfilePreviewStep({
  values,
  trackRecord,
  finalSubmission,
  companyName,
  contactName,
  onBack,
  onSubmit,
  submitting = false,
}: ProfilePreviewStepProps) {
  // Final confirmation (GP-13 wireframe): the profile can only be submitted once the person ticks this box.
  const [confirmed, setConfirmed] = useState(false);
  const [confirmError, setConfirmError] = useState("");

  const handleSubmit = () => {
    if (submitting) return;
    if (!confirmed) {
      setConfirmError("Please confirm that you reviewed the application before submitting.");
      return;
    }
    onSubmit();
  };

  const isThematic = values.investmentThesis === "Investment Theme";
  const inMarket = values.fundraisingTiming === "In Market Now";

  const groups: Row[][] = [
    [
      ["Location", values.headquarters || ""],
      ["Investment Stage", toList(values.investmentStages).join(", ")],
      ["Investment Focus", values.investmentThesis || ""],
      ["Specializations", isThematic ? toList(values.thematicFocus).join(", ") : ""],
      ["Geographic Focus", values.hasGeoFocus === "Yes" ? values.geoFocus || "" : ""],
    ],
    [
      ["Committed Capital", formatCapital(values.totalCommittedCapital || "")],
      ["First Investment", values.firstInvestmentYear || ""],
      ["Closed Blind Pool Funds", values.blindPoolFunds || ""],
      ["Closed SPVs", values.spvs || ""],
    ],
    [
      ["Next Fundraising", values.fundraisingTiming || ""],
      ["Target Fund Size", inMarket ? formatMillions(values.targetFundSize || "") : ""],
      ["Minimum Check Size", inMarket ? values.minCheckSize || "" : ""],
      ["Expected Final Close", inMarket ? values.expectedFinalClose || "" : ""],
    ],
    [
      ["Partners (men)", values.partnerMen || ""],
      ["Partners (women)", values.partnerWomen || ""],
      ["Partners (other)", values.partnerOtherGender || ""],
      ["Partner Background", values.investorBackground || ""],
      ["Partner Racial/Ethnic", parseEthnicities(values.partnerEthnicities).join(", ")],
      ["Partner Other", toList(values.teamAlsoIncludes).join(", ")],
    ],
  ];

  const fundCount = /^\d+$/.test(trackRecord.numberOfFunds) ? Number(trackRecord.numberOfFunds) : 0;
  const shownFunds = trackRecord.funds.slice(0, fundCount);

  return (
    // zoom keeps this page the same size as the application form (about 1024px wide)
    <div
      style={{ zoom: 1.2 }}
      className="mx-auto w-full max-w-[853px] space-y-5 px-4 py-6 sm:px-6 md:py-8 font-sans text-[#333333]"
    >
      {/* Heading and instructions */}
      <div>
        <h1 className="flex items-center gap-2.5 text-xl font-bold uppercase tracking-wide text-[#1F5FBF] before:h-5 before:w-1 before:rounded-full before:bg-[#2d9ab7] before:content-['']">
          PROFILE REVIEW
        </h1>
        <p className="mt-3 rounded-xl border border-[#cfe3e8] bg-[#ebf6f8] px-4 py-3 text-xs leading-relaxed text-[#315868]">
          Review your profile below. To make changes hit the Back button.{" "}
          <strong>If you like it, hit Submit Profile.</strong> Remember you can return at any time and make further
          edits using the link emailed to you previously.
        </p>
      </div>

      {/* Company */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-4">
          {finalSubmission.companyLogoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={finalSubmission.companyLogoUrl}
              alt={`${companyName} logo`}
              className="h-16 max-w-[160px] rounded-lg border border-slate-200 bg-white object-contain p-1.5"
            />
          )}
          <div className="min-w-0">
            <h2 className="break-words text-2xl font-bold uppercase leading-tight text-[#1B365D]">{companyName}</h2>
            {finalSubmission.headline && (
              <p className="mt-1.5 text-sm leading-snug text-slate-600">{finalSubmission.headline}</p>
            )}
          </div>
        </div>
      </section>

      {/* Contact and firm details */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[230px_1fr]">
          <div className="h-fit rounded-xl bg-slate-50 p-4 text-[11px] leading-snug ring-1 ring-slate-200">
            {finalSubmission.headshotUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={finalSubmission.headshotUrl}
                alt={`${contactName} headshot`}
                className="mb-3 h-24 w-24 rounded-xl object-cover ring-2 ring-white"
              />
            )}
            <p className="text-[13px] font-bold text-[#1B365D]">{contactName}</p>
            {values.title && <p className="mt-0.5 text-slate-600">{values.title}</p>}
            {values.contactEmail && (
              <a href={`mailto:${values.contactEmail}`} className="mt-1.5 block break-words font-medium text-[#1F5FBF] hover:underline">
                {values.contactEmail}
              </a>
            )}
          </div>

          <div className="divide-y divide-slate-200">
            {groups.map((rows, groupIndex) => (
              <dl key={groupIndex} className="space-y-1.5 py-3 text-[12px] first:pt-0 last:pb-0">
                {rows.map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[170px_1fr] gap-3">
                    <dt className="font-semibold text-slate-500">{label}</dt>
                    <dd className={value ? "font-medium text-slate-800" : "text-slate-300"}>{value || "\u2014"}</dd>
                  </div>
                ))}
              </dl>
            ))}
          </div>
        </div>
      </section>

      {finalSubmission.executiveSummary && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div
            className={`text-[12px] leading-relaxed text-slate-700 ${richContentCls}`}
            // the editor output is sanitised first (scripts, event handlers and unsafe links removed)
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(finalSubmission.executiveSummary) }}
          />
        </section>
      )}

      {/* Track record */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="mb-3 flex items-center gap-2.5 border-b border-slate-200 pb-3 text-[13px] font-bold uppercase tracking-wider text-[#1B365D] before:h-4 before:w-1 before:rounded-full before:bg-[#2d9ab7] before:content-['']">
          TRACK RECORD
        </h3>
        {fundCount === 0 ? (
          <p className="text-[12px] text-slate-600">
            This GP is not sharing performance data here. Contact them directly for more information.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
            <table className="w-full min-w-[640px] text-left text-[11px]">
              <thead>
                <tr className="bg-slate-50 font-bold text-slate-600">
                  <th className="px-3 py-2">Fund</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Vintage</th>
                  <th className="px-3 py-2">As Of</th>
                  <th className="px-3 py-2">Size (M)</th>
                  <th className="px-3 py-2">Called (%)</th>
                  <th className="px-3 py-2">DPI (%)</th>
                  <th className="px-3 py-2">RVPI (%)</th>
                  <th className="px-3 py-2">Net IRR (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {shownFunds.map((fund) => (
                  <tr key={fund.id} className="even:bg-slate-50/50">
                    <td className="px-3 py-2 font-medium">{fund.name}</td>
                    <td className="px-3 py-2">{FUND_TYPE_LABELS[fund.type] || fund.type}</td>
                    <td className="px-3 py-2">{fund.vintage}</td>
                    <td className="px-3 py-2">{fund.asOf}</td>
                    <td className="px-3 py-2">{fund.size}</td>
                    <td className="px-3 py-2">{fund.called}</td>
                    <td className="px-3 py-2">{fund.dpi}</td>
                    <td className="px-3 py-2">{fund.rvpi}</td>
                    <td className="px-3 py-2">{fund.netIrr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Confirmation and actions */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="space-y-2">
          <CheckOption
            checked={confirmed}
            onChange={() => {
              setConfirmed((current) => !current);
              setConfirmError("");
            }}
          >
            I confirm that I have reviewed the application information and want to submit it for RAISE review.
          </CheckOption>
          <FieldError message={confirmError} />
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="rounded-lg bg-[#2d9ab7] px-7 py-2.5 text-xs font-semibold uppercase tracking-wide text-white shadow-sm transition hover:bg-[#258399] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Submitting…" : "Submit Profile"}
          </button>
        </div>
      </section>
    </div>
  );
}
