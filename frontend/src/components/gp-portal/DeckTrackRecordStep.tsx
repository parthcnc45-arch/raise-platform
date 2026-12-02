"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { CircleCheck, FileText, RefreshCw, Trash2, Upload } from "lucide-react";
import PerformanceMetricsModal from "./PerformanceMetricsModal";
import InfoModal from "./InfoModal";
import {
  BodyText,
  FieldError,
  HelpLink,
  PageTitle,
  SectionHeading,
  SelectInput,
  inputCls,
} from "./formUi";
import RichTextEditor from "./RichTextEditor";
import { DECK_LIMIT_MIB } from "./gpFormApi";
import type { TrackRecordData, TrackRecordFund } from "./types";

type DeckTrackRecordStepProps = {
  uploadPercent: number | null;
  value: TrackRecordData;
  onChange: (next: TrackRecordData) => void;
  onFileChange: (file?: File) => void;
  onViewDeck: () => void;
  deckError?: string;
  countError?: string;
};

const FUND_TYPES = [
  { label: "Current firm blind pool", value: "Current BP" },
  { label: "Current firm SPV", value: "Current SPV" },
  { label: "Prior firm blind pool", value: "Prior BP" },
  { label: "Prior firm SPV", value: "Prior SPV" },
  { label: "Angel investment", value: "Angel" },
];

const AS_OF_DATES = ["Q2 2026", "Q1 2026", "Q4 2025", "pre Q4 2025"];

const TRACK_RECORD_COUNTS = [
  { label: "I have no track record", value: "na" },
  { label: "I prefer not to share my track record", value: "undisclosed" },
  ...Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1), value: String(i + 1) })),
];

export const emptyFund = (id: string): TrackRecordFund => ({
  id,
  name: "",
  type: "",
  vintage: "",
  asOf: "",
  size: "",
  called: "",
  dpi: "",
  rvpi: "",
  netIrr: "",
});

// Right-hand column of each fund row (the left column holds name, type, vintage and as-of)
const fundFields: Array<{ key: keyof TrackRecordFund; label: string }> = [
  { key: "size", label: "Total Size (M):" },
  { key: "called", label: "Called (%):" },
  { key: "dpi", label: "DPI (%):" },
  { key: "rvpi", label: "RVPI (%):" },
  { key: "netIrr", label: "Net IRR (%):" },
];

export default function DeckTrackRecordStep({ value, onChange, onFileChange, onViewDeck, deckError, countError, uploadPercent }: DeckTrackRecordStepProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [metricsOpen, setMetricsOpen] = useState(false);
  const [deckAccessOpen, setDeckAccessOpen] = useState(false);
  const [trackAccessOpen, setTrackAccessOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  const rowCount = /^\d+$/.test(value.numberOfFunds) ? Number(value.numberOfFunds) : 0;

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onFileChange(file);
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) onFileChange(file);
  };

  const updateFund = (index: number, field: keyof TrackRecordFund, fieldValue: string) =>
    onChange({
      ...value,
      funds: value.funds.map((fund, i) => (i === index ? { ...fund, [field]: fieldValue } : fund)),
    });

  return (
    <div className="space-y-5 [&>section]:rounded-2xl [&>section]:border [&>section]:border-slate-200 [&>section]:bg-white [&>section]:p-5 [&>section]:shadow-sm sm:[&>section]:p-6">
      {/* FUNDRAISING DECK */}
      <section className="space-y-2">
        <PageTitle>FUNDRAISING DECK</PageTitle>
        <BodyText>
          Providing a copy of your most recent fundraising deck is one of the best ways to share information about
          your fund with the Selection Committee.
        </BodyText>
        <BodyText>
          Click Upload Deck to upload your fundraising deck in PDF format <HelpLink onClick={() => setDeckAccessOpen(true)}>who can see this?</HelpLink>. If
          you are not actively fundraising, upload your most recent marketing deck or your most recent investor
          update.
        </BodyText>

        <FieldError message={deckError} />

        <input ref={fileInput} type="file" accept=".pdf,application/pdf" onChange={handleFile} className="hidden" />

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed p-4 transition sm:p-5 ${
            dragging || uploadPercent !== null
              ? "border-[#2d9ab7] bg-[#ebf6f8]"
              : value.deckFileName
                ? "border-emerald-200 bg-emerald-50/40"
                : "border-slate-300 bg-slate-50/70"
          }`}
        >
          {uploadPercent !== null ? (
            <div className="space-y-2 text-sm font-medium text-[#116076]">
              <div className="flex justify-between gap-3">
                <span>{uploadPercent === 100 ? "Finishing upload…" : "Uploading deck…"}</span>
                <span>{uploadPercent}%</span>
              </div>
              <progress aria-label="Fundraising deck upload" value={uploadPercent} max={100} className="block h-2 w-full accent-[#2d9ab7]" />
            </div>
          ) : value.deckFileName ? (
            /* Uploaded */
            <div className="flex flex-wrap items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <button type="button" onClick={onViewDeck} className="block truncate text-[13px] font-semibold text-[#116076] underline">{value.deckFileName}</button>
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" /> Deck uploaded
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Replace
                </button>
                <button
                  type="button"
                  onClick={() => onFileChange()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                </button>
              </div>
            </div>
          ) : (
            /* Nothing uploaded yet */
            <div className="flex flex-col items-center gap-3 py-2 text-center sm:flex-row sm:text-left">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-slate-400 shadow-sm ring-1 ring-slate-200">
                <FileText className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="flex-1">
                <p className="text-[13px] font-semibold text-slate-800">No deck uploaded yet</p>
                <p className="text-[11px] text-slate-500">Drag and drop a PDF here, or choose a file up to {DECK_LIMIT_MIB} MiB.</p>
              </div>
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2d9ab7] px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-white shadow-sm transition hover:bg-[#258399]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" /> Upload Deck
              </button>
            </div>
          )}
        </div>

      </section>

      {/* TRACK RECORD */}
      <section className="space-y-3">
        <SectionHeading>TRACK RECORD</SectionHeading>
        <BodyText>
          Track Record is one factor used by the Selection Committee to determine who gets invited to, and who
          presents at RAISE. If you have a track record, supplying it to the committee will greatly increase your
          chances <HelpLink onClick={() => setTrackAccessOpen(true)}>who can see this?</HelpLink>.
        </BodyText>

        <div className="space-y-2">
          <p className="text-xs font-medium text-gray-800">Select the best option for you:</p>
          <label className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
            <input
              type="radio"
              name="performanceOption"
              checked={value.performanceOption === "Operating Firm"}
              onChange={() => onChange({ ...value, performanceOption: "Operating Firm" })}
              className="h-3.5 w-3.5 accent-[#1B365D]"
            />
            <span>We are an existing firm with at least one closed fund.</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
            <input
              type="radio"
              name="performanceOption"
              checked={value.performanceOption === "First Time Fund"}
              onChange={() => onChange({ ...value, performanceOption: "First Time Fund" })}
              className="h-3.5 w-3.5 accent-[#1B365D]"
            />
            <span>We are a new firm and we have not completed the final close of our first fund.</span>
          </label>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label className="text-xs text-gray-800 sm:max-w-xl">
            I am supplying a track record including a total of this many blind pools, angel investments, and SPVs:
          </label>
          <SelectInput
            value={value.numberOfFunds}
            onChange={(next) => onChange({ ...value, numberOfFunds: next })}
            options={TRACK_RECORD_COUNTS}
          />
        </div>
        {countError && <div className="text-right"><FieldError message={countError} /></div>}

        {rowCount > 0 && (
          <div className="space-y-4 pt-2">
            <BodyText>
              Please include all of your current firm&apos;s blind pool funds first, followed by your current
              firm&apos;s SPVs, then optionally include prior investments.
            </BodyText>
            <BodyText>
              Please only provide net performance data{" "}
              <HelpLink onClick={() => setMetricsOpen(true)}>click for performance metrics definitions?</HelpLink>
            </BodyText>

            {Array.from({ length: rowCount }, (_, index) => {
              const fund = value.funds[index] ?? emptyFund(`fund-${index}`);
              return (
                <div
                  key={fund.id}
                  className="flex flex-col gap-3 rounded-lg border border-[#c9d9ee] bg-[#e8f0fb] p-4 sm:flex-row sm:gap-5"
                >
                  <span className="w-8 shrink-0 text-3xl font-light leading-none text-[#1B365D]">{index + 1}</span>

                  <div className="grid flex-1 grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
                    {/* Left column */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <label className="w-24 shrink-0 text-xs font-medium text-slate-800">Fund Name:</label>
                        <input
                          type="text"
                          value={fund.name}
                          onChange={(e) => updateFund(index, "name", e.target.value)}
                          className={`${inputCls} w-full min-w-0`}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="w-24 shrink-0 text-xs font-medium text-slate-800">Fund Type:</label>
                        <SelectInput
                          value={fund.type}
                          onChange={(next) => updateFund(index, "type", next)}
                          options={FUND_TYPES}
                          className="w-full min-w-0"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="w-24 shrink-0 text-xs font-medium text-slate-800">Vintage:</label>
                        <input
                          type="text"
                          value={fund.vintage}
                          onChange={(e) => updateFund(index, "vintage", e.target.value)}
                          className={`${inputCls} w-full min-w-0`}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="w-24 shrink-0 text-xs font-medium text-slate-800">As Of:</label>
                        <SelectInput
                          value={fund.asOf}
                          onChange={(next) => updateFund(index, "asOf", next)}
                          options={AS_OF_DATES}
                          className="w-full min-w-0"
                        />
                      </div>
                    </div>

                    {/* Right column */}
                    <div className="space-y-2">
                      {fundFields.map((field) => (
                        <div key={field.key} className="flex items-center gap-2">
                          <label className="w-28 shrink-0 text-xs font-medium text-slate-800 md:text-right">
                            {field.label}
                          </label>
                          <input
                            type="text"
                            value={fund[field.key]}
                            onChange={(e) => updateFund(index, field.key, e.target.value)}
                            className={`${inputCls} w-full min-w-0 md:w-32`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SUPPLEMENTAL INFORMATION */}
      <section className="space-y-2">
        <SectionHeading>SUPPLEMENTAL INFORMATION TO THE SELECTION COMMITTEE</SectionHeading>
        <BodyText>
          Use the text area below to provide optional supplemental information, or links to external resources for
          the Selection Committee to consider.
        </BodyText>
        <RichTextEditor
          ariaLabel="Supplemental information"
          value={value.supplementalInfo}
          onChange={(html) => onChange({ ...value, supplementalInfo: html })}
          minHeight={200}
        />
      </section>

      <PerformanceMetricsModal open={metricsOpen} onClose={() => setMetricsOpen(false)} />
      <InfoModal open={deckAccessOpen} onClose={() => setDeckAccessOpen(false)} title="Fundraising Deck Access">
        <p>
          Fundraising decks are only used by the LP Selection Committee to decide who will be invited to the RAISE Global
          Summit and who will be offered the opportunity to present at the event.
        </p>
        <p>
          If you elect to publish your profile in the RAISE Emerging Manager Database on the next page, you will have the
          option to allow the attending LPs the ability to download your fundraising deck.
        </p>
      </InfoModal>
      <InfoModal open={trackAccessOpen} onClose={() => setTrackAccessOpen(false)} title="Track Record Access">
        <p>
          By default, your track record will only be used in two ways. First, by the Selection Committee to decide who
          will be invited to the RAISE Global Summit and who will be offered the opportunity to present at the event.
          Secondly, the information will be combined with the applications of other GPs to create an anonymous aggregate
          view of all the Emerging Managers.
        </p>
        <p>
          If you elect to publish your profile in the RAISE Emerging Manager Database on the next page, you will have the
          option to allow the attending LPs the ability to see your track record.
        </p>
      </InfoModal>
    </div>
  );
}
