"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, LockKeyhole, Mail, RotateCw } from "lucide-react";
import Button from "@/components/ui/Button";
import { apiClient } from "@/utils/apiClient";
import GPEntryHeader from "./GPEntryHeader";
import { getEmailRequestSnapshot, readEmailRequest } from "./emailRequest";

const steps = [
  ["Find the RAISE application email", "Check your inbox. If needed, check your spam or promotions folder."],
  ["Open your personal sign-in link", "No password is required."],
  ["Continue your application", "You'll return to your firm's application with saved progress."],
] as const;

const tips = [
  { icon: Check, title: "Keep your place", text: "You can return to your application later and continue from your saved progress." },
  { icon: LockKeyhole, title: "Your firm stays protected", text: "Access to an existing firm's application is restricted to authorized users." },
  { icon: Mail, title: "Only your application link", text: "Use the link sent to your approved email address. Keep it private." },
];

const resendError = {
  kind: "error",
  title: "Unable to resend",
  message: "A delivery or service error occurred. Please try again.",
} as const;

const noticeStyles = {
  success: "border-[#bee0ca] bg-[#edf8f2] text-[#146039]",
  warning: "border-[#ead7ab] bg-[#fff9eb] text-[#77521b]",
  error: "border-[#efc6c2] bg-[#fff5f4] text-[#9c332a]",
};

function subscribeToSession() {
  // The entry page writes the result before navigating to this page.
  return () => {};
}

export default function GPCheckEmail() {
  const snapshot = useSyncExternalStore(subscribeToSession, getEmailRequestSnapshot, () => undefined);
  const request = readEmailRequest(snapshot ?? null);
  const entryHref = request?.mode === "return" ? "/gp-portal?mode=return" : "/gp-portal";
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState<{ kind: keyof typeof noticeStyles; title: string; message: string } | null>(null);

  const resend = async () => {
    if (!request || resending) return;
    setResending(true);
    setNotice(null);

    try {
      const response = await apiClient("/gp-applications/access-link", {
        method: "POST",
        body: JSON.stringify({ mode: "resend", email: request.email, applicationId: request.applicationId }),
      });
      const result = await response.json().catch(() => null);

      if (response.ok && result?.success) {
        setNotice({
          kind: "success",
          title: "Email link sent again",
          message: "We resent your original application link. Check your inbox or spam folder.",
        });
      } else if (response.status === 429) {
        setNotice({
          kind: "warning",
          title: "Too many link requests",
          message: result?.message || "Please wait a few minutes before requesting another link.",
        });
      } else if (response.status === 404 && result?.code === "APPLICATION_NOT_FOUND") {
        setNotice({ kind: "error", title: "No application found", message: result.message });
      } else if (response.status === 409 && result?.code === "STORED_LINK_UNAVAILABLE") {
        setNotice({ kind: "error", title: "Previous link unavailable", message: result.message });
      } else {
        setNotice(resendError);
      }
    } catch {
      setNotice(resendError);
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <GPEntryHeader />
      <main className="mx-auto mb-[25px] mt-[22px] w-full max-w-[1220px] px-3 min-[621px]:mt-[55px] min-[621px]:px-6">
        <nav aria-label="Breadcrumb" className="mb-[19px] text-xs text-[#71818b]">
          <Link href={entryHref} className="hover:underline">RAISE Portal</Link>
          <span className="font-semibold text-[#304b59]"> / GP Application / Check Your Email</span>
        </nav>

        {snapshot === undefined ? (
          <div className="h-40 rounded-[15px] border border-[#d8e4e8] bg-white" role="status" aria-label="Loading email confirmation" />
        ) : !request ? (
          <section className="rounded-[15px] border border-[#d8e4e8] bg-white p-6 sm:p-9">
            <h1 className="text-2xl font-semibold">Request an application link</h1>
            <p className="mt-2 text-sm text-[#5d747e]">Start a new application or enter the email address associated with your existing application.</p>
            <Link href="/gp-portal" className="mt-4 inline-block font-semibold text-[#258399] hover:underline">Go to application entry</Link>
          </section>
        ) : (
          <section aria-labelledby="check-email-title" className="grid overflow-hidden rounded-[15px] border border-[#d8e4e8] bg-white shadow-[0_14px_45px_rgba(19,55,70,0.055)] min-[921px]:min-h-[595px] min-[921px]:grid-cols-[61%_39%]">
            <div className="min-w-0 px-6 py-[29px] min-[621px]:max-[921px]:p-[35px] min-[921px]:px-[58px] min-[921px]:pb-[43px] min-[921px]:pt-12">
              <p className="text-[11px] font-extrabold tracking-[1.2px] text-[#29728a] uppercase">Email verification · Application access</p>
              <div className="my-[22px] flex size-[76px] items-center justify-center rounded-[22px] border border-[#cfe3e8] bg-[#ebf6f8] text-[#116076]">
                <Mail size={36} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h1 id="check-email-title" className="mb-[13px] text-[28px] font-bold leading-[1.15] tracking-[-1.3px] min-[621px]:max-[921px]:text-[32px] min-[921px]:text-[36px]">Check your email</h1>
              <p className="mb-[22px] max-w-[480px] text-sm leading-[1.7] text-[#5d747e]">
                {request.mode === "return"
                  ? "We sent a sign-in link for your existing RAISE application. Open the email to return to your application."
                  : "Your application access link is on its way. Open the email and use the link to continue your RAISE application."}
              </p>
              <div className="mb-6 flex items-center gap-3 rounded-[9px] border border-[#dbe6e9] bg-[#f6f9fa] px-[18px] py-[15px]">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[#d9e5e9] bg-white text-[#258399]">
                  <Mail size={16} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <strong className="block text-[13px] [overflow-wrap:anywhere]">{request.email}</strong>
                  <p className="text-[11px] text-[#657d88]">Application access link · RAISE Global Summit</p>
                </div>
              </div>

              {notice && (
                <div role={notice.kind === "success" ? "status" : "alert"} className={`mb-5 rounded-lg border px-[15px] py-[13px] text-xs ${noticeStyles[notice.kind]}`}>
                  <strong className="mb-[3px] block text-[13px]">{notice.title}</strong>
                  {notice.message}
                </div>
              )}

              <ol className="grid gap-[17px] border-t border-[#e7eff1] pt-5">
                {steps.map(([title, description], index) => (
                  <li key={title} className="flex items-start gap-[13px]">
                    <span aria-hidden="true" className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-[#e5f2f4] text-[11px] font-bold text-[#258399]">{index + 1}</span>
                    <div>
                      <strong className="block text-[13px]">{title}</strong>
                      <p className="text-xs text-[#657d88]">{description}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-[27px] flex flex-col gap-[11px] min-[621px]:flex-row min-[621px]:flex-wrap min-[621px]:items-center">
                <Button type="button" variant="outline" size="sm" onClick={resend} isLoading={resending} className="min-h-[43px] gap-[7px] rounded-[7px] border-[#bdd4da] px-[15px] font-bold text-[#116076] hover:bg-[#f1f8f9]">
                  {!resending && <RotateCw size={14} aria-hidden="true" />}
                  {resending ? "Resending..." : "Resend email link"}
                </Button>
                <Link href={entryHref} className="px-1 py-2.5 text-center text-xs font-bold text-[#116076] hover:underline">
                  Use a different email address
                </Link>
              </div>
            </div>

            <aside aria-labelledby="check-email-help" className="min-w-0 border-t border-[#d9e8eb] bg-[#edf5f6] px-6 py-[27px] min-[621px]:max-[921px]:px-[35px] min-[621px]:max-[921px]:py-[25px] min-[921px]:border-l min-[921px]:border-t-0 min-[921px]:px-[39px] min-[921px]:pb-10 min-[921px]:pt-[50px]">
              <p className="text-[11px] font-extrabold tracking-[1.15px] text-[#116076] uppercase">What happens next?</p>
              <h2 id="check-email-help" className="mt-[11px] mb-[22px] text-[23px] leading-[1.52] font-bold tracking-[-0.55px]">One secure link.<br />No password.</h2>
              <ul className="grid grid-cols-1 gap-[22px] min-[621px]:max-[921px]:grid-cols-2">
                {tips.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="flex items-start gap-3">
                    <span className="flex size-[33px] shrink-0 items-center justify-center rounded-[10px] border border-[#d4e8ec] bg-white text-[#216b7d]">
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <div>
                      <strong className="mb-0.5 block text-[13px]">{title}</strong>
                      <p className="text-xs leading-[1.65] text-[#63808c]">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <details open className="group mt-[17px] border-t border-[#d8e8eb] pt-[17px]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-xs font-bold text-[#315868] [&::-webkit-details-marker]:hidden">
                  Didn&apos;t receive the email?
                  <span aria-hidden="true" className="group-open:hidden">+</span>
                  <span aria-hidden="true" className="hidden group-open:inline">−</span>
                </summary>
                <ul className="mt-2.5 list-disc pl-5 text-xs leading-[1.8] text-[#67838e]">
                  <li>Check your spam, junk, and promotions folders.</li>
                  <li>Make sure you entered the correct email address.</li>
                  <li>Use Resend email link to request a new message.</li>
                  <li>If the email is still missing, contact the RAISE team.</li>
                </ul>
              </details>
            </aside>
          </section>
        )}
      </main>
    </>
  );
}
