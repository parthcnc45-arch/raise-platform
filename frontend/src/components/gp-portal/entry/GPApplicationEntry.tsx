"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Mail, RotateCw } from "lucide-react";
import { cn } from "@/utils";
import { apiClient } from "@/utils/apiClient";
import GPEntryHeader from "./GPEntryHeader";
import { CHECK_EMAIL_PATH, getDeliveryFailure, rememberEmailRequest, type ApplicationEntryMode } from "./emailRequest";

// The event is shown as branding only; the GP never chooses it.
const EVENT_NAME = "Global Summit";

type FieldKey = "firstName" | "lastName" | "firmName" | "email";
type NoticeKind = "info" | "success" | "warning" | "error";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const emptyValues = (): Record<FieldKey, string> => ({
  firstName: "",
  lastName: "",
  firmName: "",
  email: "",
});

const MODE_COPY = {
  new: {
    heading: "Start a new application",
    subheading: "Tell us who you are. We will email you a link to access your firm's application.",
    submit: "Email my application link",
    note: "No password required. You can return to the application later.",
  },
  return: {
    heading: "Continue your application",
    subheading: "Enter the email address associated with your application. We will send you an access link.",
    submit: "Email my sign-in link",
    note: "If your email is authorized, you will receive a link to continue.",
  },
} as const;

const NOTICE_STYLES: Record<NoticeKind, string> = {
  warning: "border-[#ead7ab] bg-[#fff9eb] text-[#77521b]",
  info: "border-[#bfd6db] bg-[#f2f9fa] text-[#315d6d]",
  success: "border-[#bee0c9] bg-[#edf9f1] text-[#145a32]",
  error: "border-[#f4c6c2] bg-[#fff4f3] text-[#9b2e27]",
};

const EMAIL_REQUEST_ERROR = {
  kind: "error",
  title: "Email request could not be completed",
  message: "A delivery or service error occurred. Please try again.",
} as const;

const BENEFITS = [
  { icon: Check, title: "One application per firm", text: "Work together without duplicate submissions." },
  { icon: RotateCw, title: "Save and return", text: "Continue your application using your email link." },
  { icon: Mail, title: "No password to remember", text: "Get an application access link by email." },
];

type FieldProps = {
  id: FieldKey;
  label: string;
  placeholder: string;
  value: string;
  error?: string;
  hint?: string;
  type?: string;
  autoComplete?: string;
  full?: boolean;
  onChange: (value: string) => void;
};

function Field({ id, label, placeholder, value, error, hint, type = "text", autoComplete, full, onChange }: FieldProps) {
  return (
    <div className={cn("flex flex-col gap-[7px]", full && "min-[681px]:col-span-2")}>
      <label htmlFor={id} className="text-xs font-[650] text-[#344852]">
        {label}
        <span className="ml-[3px] text-[#b44c40]">*</span>
      </label>
      <input
        id={id}
        name={id}
        type={type}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          "h-11 rounded-[7px] border bg-white px-3 text-[13px] text-[#283f48] outline-none transition-[border-color,box-shadow] placeholder:text-[#9cadb5] focus:border-[#2d9ab7] focus:shadow-[0_0_0_3px_rgba(45,154,183,0.15)]",
          error ? "border-[#b42318] bg-[#fffafa]" : "border-[#cddae0]"
        )}
      />
      {hint && !error && <span className="text-[11px] text-[#758993]">{hint}</span>}
      {error && (
        <span id={`${id}-error`} className="text-[11px] text-[#b42318]">
          {error}
        </span>
      )}
    </div>
  );
}

export default function GPApplicationEntry({ initialMode }: { initialMode: ApplicationEntryMode }) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [values, setValues] = useState(emptyValues);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [notice, setNotice] = useState<{ kind: NoticeKind; title: string; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const noticeRef = useRef<HTMLDivElement>(null);

  const isNew = mode === "new";
  const copy = MODE_COPY[mode];

  // Move focus to the notice so screen readers announce it.
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const switchMode = (next: ApplicationEntryMode) => {
    if (next === mode) return;
    setMode(next);
    setErrors({});
    setNotice(null);
  };

  const updateValue = (key: FieldKey, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    // Clear stale notices and the field's own error as soon as the user edits it.
    setNotice((current) => (current ? null : current));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const validate = (): boolean => {
    const next: Partial<Record<FieldKey, string>> = {};
    const requiredKeys: FieldKey[] = isNew ? ["firstName", "lastName", "firmName", "email"] : ["email"];

    for (const key of requiredKeys) {
      if (!values[key].trim()) next[key] = "This field is required.";
    }

    // Same length limits as the API
    if (isNew) {
      for (const key of ["firstName", "lastName"] as const) {
        const length = values[key].trim().length;
        if (length > 0 && (length < 2 || length > 50) && !next[key]) next[key] = "Must be between 2 and 50 characters.";
      }
      const firmLength = values.firmName.trim().length;
      if (firmLength > 0 && (firmLength < 2 || firmLength > 100) && !next.firmName) {
        next.firmName = "Must be between 2 and 100 characters.";
      }
    }

    const email = values.email.trim();
    if (email && !EMAIL_PATTERN.test(email)) {
      next.email = "Enter a valid email address, such as name@firm.com.";
    }

    // An email address or a bare number is not a firm name.
    const firm = values.firmName.trim();
    if (isNew && firm && (firm.includes("@") || !/[a-zA-Z]/.test(firm))) {
      next.firmName = "Enter the firm name, not an email address or only numbers.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice(null);

    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const email = values.email.trim();
      const response = await apiClient("/gp-applications/access-link", {
        method: "POST",
        body: JSON.stringify({
          mode,
          email,
          ...(isNew
            ? { firstName: values.firstName.trim(), lastName: values.lastName.trim(), company: values.firmName.trim() }
            : {}),
        }),
      });
      const result = await response.json().catch(() => null);
      const deliveryFailure = getDeliveryFailure(response.status, result?.message);

      if (deliveryFailure) {
        setNotice(deliveryFailure);
      } else if (response.status === 409 && result?.code === "APPLICATION_ALREADY_EXISTS") {
        setNotice({
          kind: "info",
          title: "An application already exists for this email address",
          message: result.message,
        });
      } else if (response.status === 404 && result?.code === "APPLICATION_NOT_FOUND") {
        setNotice({
          kind: "error",
          title: "No application found",
          message: result.message,
        });
      } else if (response.status === 409 && result?.code === "STORED_LINK_UNAVAILABLE") {
        setNotice({
          kind: "error",
          title: "Previous link unavailable",
          message: result.message,
        });
      } else if (response.ok && result?.success) {
        const applicationId = typeof result.applicationId === "string" ? result.applicationId : undefined;
        if (rememberEmailRequest({ email, mode, applicationId })) {
          router.push(CHECK_EMAIL_PATH);
          return;
        }

        setNotice({
          kind: "success",
          title: "Check your email",
          message: `${result.message} (${email})`,
        });
        if (isNew) setValues(emptyValues());
      } else if (response.status >= 500) {
        setNotice(EMAIL_REQUEST_ERROR);
      } else {
        setNotice({
          kind: "error",
          title: response.status === 409 ? "Applications are not open" : EMAIL_REQUEST_ERROR.title,
          message: result?.message || "Something went wrong. Please try again.",
        });
      }
    } catch {
      setNotice(EMAIL_REQUEST_ERROR);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <GPEntryHeader />

      <main className="mx-auto mb-[38px] mt-5 w-full max-w-[1220px] px-3 min-[681px]:mt-[35px] min-[681px]:px-6 min-[901px]:mt-[58px]">
        <div className="mb-3 flex items-center justify-between text-xs text-[#71818b] min-[681px]:mb-[19px]">
          <span>
            RAISE Portal <span className="font-semibold text-[#304b59]">/ GP Application Entry</span>
          </span>
        </div>

        <section
          aria-label="GP application entry"
          className="flex flex-col overflow-hidden rounded-[15px] border border-[#d8e4e8] bg-white shadow-[0_14px_45px_rgba(19,55,70,0.055)] min-[681px]:grid min-[681px]:min-h-[604px] min-[681px]:grid-cols-[40%_60%] min-[901px]:grid-cols-[44%_56%]"
        >
          {/* Intro side */}
          <div className="relative flex flex-col justify-between overflow-hidden bg-[#eaf4f5] px-[25px] py-7 after:pointer-events-none after:absolute after:-bottom-[217px] after:-right-[220px] after:h-[380px] after:w-[380px] after:rounded-full after:border after:border-[rgba(45,154,183,0.15)] after:shadow-[0_0_0_36px_rgba(255,255,255,0.16),0_0_0_78px_rgba(255,255,255,0.1)] after:content-[''] min-[681px]:px-[26px] min-[681px]:py-[39px] min-[901px]:pb-[45px] min-[901px]:pl-12 min-[901px]:pr-[47px] min-[901px]:pt-[51px]">
            <div className="relative z-[1]">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#cfe3e8] bg-white/70 px-3 py-1 text-[10px] font-bold uppercase tracking-[1.4px] text-[#258399]">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-[#2d9ab7]" />
                RAISE {EVENT_NAME}
              </div>
              <h1 className="my-3 max-w-none text-[26px] font-[650] leading-[1.18] tracking-[-1.35px] min-[681px]:my-[19px] min-[681px]:max-w-[375px] min-[681px]:text-[30px] min-[901px]:text-[35px]">
                Apply once.
                <br />
                <span className="text-[#2d9ab7]">
                  Build connections
                  <br />
                  that matter.
                </span>
              </h1>
              <p className="max-w-none text-sm text-[#516e79] min-[681px]:max-w-[345px]">
                Begin your fund application or continue where you left off. Your information stays linked to your firm.
              </p>
            </div>
            <div className="relative z-[1] mt-[49px] hidden gap-3 min-[681px]:grid">
              {BENEFITS.map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex items-start gap-[13px] rounded-[10px] border border-[#d4e8ec] bg-white px-[14px] py-3 shadow-[0_2px_8px_rgba(19,55,70,0.04)]">
                  <div className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-[8px] bg-[#eaf4f5] text-[#258399]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <strong className="mb-px block text-[13px] font-[650]">{title}</strong>
                    <span className="text-xs text-[#607985]">{text}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Form side */}
          <div className="px-6 py-[29px] min-[681px]:px-[30px] min-[681px]:py-9 min-[901px]:px-[59px] min-[901px]:pb-[42px] min-[901px]:pt-[47px]">
            <h2 className="mb-2.5 text-2xl font-[650] leading-[1.2] tracking-[-0.9px] min-[681px]:text-[27px]">
              {copy.heading}
            </h2>
            <p className="mb-[26px] max-w-[500px] text-[13px] text-[#667b85]">{copy.subheading}</p>

            <div
              ref={noticeRef}
              tabIndex={-1}
              role={notice?.kind === "error" ? "alert" : "status"}
              className={cn(
                "mb-[18px] rounded-[9px] border px-[17px] py-[15px] text-[12.5px] leading-[1.55] shadow-[0_2px_8px_rgba(0,0,0,0.025)] outline-none",
                notice ? NOTICE_STYLES[notice.kind] : "hidden"
              )}
            >
              {notice && (
                <>
                  <strong className="mb-[3px] block text-[13px]">{notice.title}</strong>
                  <span>{notice.message}</span>
                </>
              )}
            </div>

            <div role="tablist" aria-label="Application access mode" className="mb-6 flex gap-[25px] border-b border-[#dce5e8]">
              {(
                [
                  { id: "new", label: "New application" },
                  { id: "return", label: "Continue existing application" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === tab.id}
                  onClick={() => switchMode(tab.id)}
                  className={cn(
                    "-mb-px border-b-2 bg-transparent pb-[13px] text-[13px] font-semibold transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[rgba(45,154,183,0.3)]",
                    mode === tab.id ? "border-[#258399] text-[#258399]" : "border-transparent text-[#6d8390]"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} noValidate>
              <div className="grid grid-cols-1 gap-x-4 gap-y-[17px] min-[681px]:grid-cols-2">
                {isNew && (
                  <>
                    <Field
                      id="firstName"
                      label="First name"
                      placeholder="Enter first name"
                      autoComplete="given-name"
                      value={values.firstName}
                      error={errors.firstName}
                      onChange={(value) => updateValue("firstName", value)}
                    />
                    <Field
                      id="lastName"
                      label="Last name"
                      placeholder="Enter last name"
                      autoComplete="family-name"
                      value={values.lastName}
                      error={errors.lastName}
                      onChange={(value) => updateValue("lastName", value)}
                    />
                    <Field
                      id="firmName"
                      label="Firm name"
                      placeholder="Enter your firm's name"
                      autoComplete="organization"
                      full
                      value={values.firmName}
                      error={errors.firmName}
                      onChange={(value) => updateValue("firmName", value)}
                    />
                  </>
                )}
                <Field
                  id="email"
                  label="Work email address"
                  type="email"
                  placeholder="name@firm.com"
                  autoComplete="email"
                  full
                  value={values.email}
                  error={errors.email}
                  hint="We will use this address to send your secure access link."
                  onChange={(value) => updateValue("email", value)}
                />
              </div>

              <div className="mt-[22px]">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex h-[45px] w-full items-center justify-center gap-2.5 rounded-[7px] border border-[#2d9ab7] bg-[#2d9ab7] text-[13px] font-[650] text-white transition-colors hover:bg-[#258399] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[rgba(45,154,183,0.3)] disabled:opacity-70"
                >
                  <span>{isSubmitting ? "Sending..." : copy.submit}</span>
                  <span aria-hidden="true">→</span>
                </button>
                <div className="mt-3.5 text-center text-[11.5px] text-[#768891]">{copy.note}</div>
              </div>
            </form>
          </div>
        </section>
      </main>
    </>
  );
}
