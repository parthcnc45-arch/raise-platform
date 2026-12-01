import type { ReactNode } from "react";

// Shared building blocks that mirror the official RAISE GP portal form style.

export const inputCls =
  "h-11 text-sm border border-slate-300 rounded-lg px-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500";

export const textareaCls =
  "w-full text-sm leading-relaxed border border-slate-300 rounded-lg p-3.5 bg-white text-slate-900 placeholder:text-slate-400 shadow-sm transition hover:border-slate-400 focus:outline-none focus:border-[#2d9ab7] focus:ring-4 focus:ring-[#2d9ab7]/15 disabled:bg-slate-50 disabled:text-slate-500";

// Section header used on every page of the application form: an accent bar, the title and a divider under it.
export const sectionTitleCls =
  "mb-4 flex items-center gap-2.5 border-b border-slate-200 pb-3 text-[13px] font-bold uppercase tracking-wider text-[#1B365D] before:h-4 before:w-1 before:rounded-full before:bg-[#2d9ab7] before:content-['']";

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className={sectionTitleCls}>{children}</h1>;
}

export function SectionHeading({ children }: { children: ReactNode }) {
  return <h2 className={sectionTitleCls}>{children}</h2>;
}

export function BodyText({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[#333333] text-xs leading-relaxed ${className}`}>{children}</p>;
}

// Blue "(help text)" link. Pass onClick to make it open a popup; otherwise it is only styled text.
export function HelpLink({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  if (!onClick) {
    return <span className="text-[#1F5FBF] cursor-pointer hover:underline">({children})</span>;
  }
  return (
    <button type="button" onClick={onClick} className="text-[#1F5FBF] hover:underline">
      ({children})
    </button>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <span className="text-[10px] text-gray-500">{children}</span>;
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span role="alert" className="text-[11px] font-medium text-red-600">{message}</span>;
}

type Option = string | { label: string; value: string };

export function SelectInput({
  value,
  onChange,
  options,
  className = "w-full sm:w-72",
}: {
  value: string;
  onChange: (next: string) => void;
  options: Option[];
  className?: string;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} ${className}`}>
      <option value="">Please select...</option>
      {options.map((opt) => {
        const o = typeof opt === "string" ? { label: opt, value: opt } : opt;
        return (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        );
      })}
    </select>
  );
}

// A question on the left with its control on the right, with an optional inline error.
export function QuestionRow({
  question,
  error,
  children,
}: {
  question: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="text-[13px] leading-relaxed text-slate-700 sm:max-w-xl">{question}</div>
        <div className="shrink-0">{children}</div>
      </div>
      {error && <div className="text-right"><FieldError message={error} /></div>}
    </div>
  );
}

// Fixed-width label with its control next to it (used for simple text inputs).
export function LabelRow({
  label,
  error,
  children,
}: {
  label: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center">
      <label className="w-52 text-[13px] font-semibold text-slate-700 shrink-0">{label}</label>
      {children}
      {error && (
        <span className="basis-full text-[11px] font-medium text-red-600 sm:pl-52">{error}</span>
      )}
    </div>
  );
}

// A checkbox shown as a selectable card. The whole card is clickable and turns teal once it is checked.
export function CheckOption({
  checked,
  onChange,
  children,
  strong = false,
  disabled = false,
  className = "",
}: {
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
  strong?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-[13px] leading-snug transition focus-within:ring-4 focus-within:ring-[#2d9ab7]/15 ${
        disabled
          ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"
          : checked
            ? "cursor-pointer border-[#2d9ab7] bg-[#ebf6f8] text-[#116076]"
            : "cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
      } ${strong ? "font-semibold" : checked ? "font-medium" : ""} ${className}`}
    >
      <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} className="h-4 w-4 shrink-0 accent-[#2d9ab7] disabled:cursor-not-allowed" />
      <span>{children}</span>
    </label>
  );
}

// A radio button shown as a selectable card (same look as CheckOption). Use inside a group that shares one `name`.
export function RadioOption({
  name,
  checked,
  onChange,
  children,
  className = "",
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-[13px] leading-snug transition focus-within:ring-4 focus-within:ring-[#2d9ab7]/15 ${
        checked
          ? "border-[#2d9ab7] bg-[#ebf6f8] text-[#116076] shadow-sm"
          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
      } ${className}`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-0.5 h-4 w-4 shrink-0 accent-[#2d9ab7]" />
      <span className={checked ? "font-semibold" : "font-medium"}>{children}</span>
    </label>
  );
}

export function CheckboxList({
  options,
  selected,
  onToggle,
  columns = 1,
  max,
}: {
  options: string[];
  selected: string[];
  onToggle: (option: string) => void;
  columns?: 1 | 2;
  // When set, no more than this many options can be chosen: once the limit is reached the others are disabled.
  max?: number;
}) {
  // Count only choices that are actually shown, so a stale saved value can never use up the limit invisibly.
  const chosen = selected.filter((item) => options.includes(item));
  const limitReached = max !== undefined && chosen.length >= max;
  return (
    <div className="space-y-2">
      <div className={`grid gap-2 ${columns === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
        {options.map((opt) => {
          const isSelected = selected.includes(opt);
          return (
            <CheckOption key={opt} checked={isSelected} disabled={limitReached && !isSelected} onChange={() => onToggle(opt)}>
              {opt}
            </CheckOption>
          );
        })}
      </div>
      {max !== undefined && (
        <p className={`text-[11px] ${limitReached ? "font-semibold text-[#116076]" : "text-slate-500"}`} aria-live="polite">
          {chosen.length} of {max} selected{limitReached ? " — unselect one to choose a different option" : ""}
        </p>
      )}
    </div>
  );
}

// The selected racial/ethnic identities are stored in one string. One option itself contains a comma
// ("Hispanic, Latinx, or Spanish Origin"), so the options are joined with "|" instead of ",".
// Drafts saved earlier used commas, so those are still read correctly.
const HISPANIC_OPTION = "Hispanic, Latinx, or Spanish Origin";
export const parseEthnicities = (stored?: string): string[] => {
  const value = stored || "";
  if (value.includes("|")) return value.split("|").map((item) => item.trim()).filter(Boolean);
  return value
    .split(HISPANIC_OPTION)
    .join("\u0000")
    .split(",")
    .map((item) => item.trim().split("\u0000").join(HISPANIC_OPTION))
    .filter(Boolean);
};
export const joinEthnicities = (items: string[]): string => items.join("|");

export const toList = (csv: string | undefined) => (csv || "").split(",").map((s) => s.trim()).filter(Boolean);
