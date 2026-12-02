"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { LockKeyhole, Mail, RotateCw } from "lucide-react";
import Button from "@/components/ui/Button";
import { apiClient } from "@/utils/apiClient";
import GPEntryHeader from "./GPEntryHeader";
import { getDeliveryFailure, getEmailRequestSnapshot, readEmailRequest } from "./emailRequest";

const steps = [
  ["Find the RAISE application email", "Check your inbox. If needed, check your spam or promotions folder."],
  ["Open your personal sign-in link", "No password is required."],
  ["Open your application", "Your link takes you to your firm's GP portal."],
] as const;

const tips = [
  { icon: LockKeyhole, title: "Your firm stays protected", text: "Access to an existing firm's application is restricted to authorized users." },
  { icon: Mail, title: "Only your application link", text: "Use the link sent to your approved email address. Keep it private." },
];

const resendError = {
  kind: "error",
  title: "Email delivery failed",
  message: "The email provider could not complete the request. Your request is not confirmed; retry the email request when service is restored.",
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
      const deliveryFailure = getDeliveryFailure(response.status);

      if (response.ok && result?.success) {
        setNotice({
          kind: "success",
          title: "Email link requested again",
          message: "If the email is authorized, a replacement link has been sent.",
        });
      } else if (deliveryFailure) {
        setNotice(deliveryFailure);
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
      <main className="mx-auto mb-[38px] mt-5 w-full max-w-[1220px] px-3 min-[681px]:mt-[35px] min-[681px]:px-6 min-[901px]:mt-[58px]">
        <nav aria-label="Breadcrumb" className="mb-3 text-xs text-[#71818b] min-[681px]:mb-[19px]">
          <Link href={entryHref} className="hover:underline">RAISE Portal</Link>
          <span className="font-semibold text-[#304b59]"> / GP Application / Check Your Email</span>
        </nav>

        {snapshot === undefined ? (
          <div className="flex h-40 items-center justify-center rounded-[15px] border border-[#d8e4e8] bg-white">
            <div className="h-7 w-7 animate-spin rounded-full border-[2.5px] border-[#2d9ab7] border-t-transparent" role="status" aria-label="Loading email confirmation" />
          </div>
        ) : !request ? (
          <section className="rounded-[15px] border border-[#d8e4e8] bg-white p-6 sm:p-9">
            <h1 className="text-2xl font-semibold">Request an application link</h1>
            <p className="mt-2 text-sm text-[#5d747e]">Start a new application or enter the email address associated with your existing application.</p>
            <Link href="/gp-portal" className="mt-4 inline-block font-semibold text-[#258399] hover:underline">Go to application entry</Link>
          </section>
        ) : (
          <section aria-labelledby="check-email-title" className="flex flex-col overflow-hidden rounded-[15px] border border-[#d8e4e8] bg-white shadow-[0_14px_45px_rgba(19,55,70,0.055)] min-[681px]:grid min-[681px]:min-h-[604px] min-[681px]:grid-cols-[40%_60%] min-[901px]:grid-cols-[44%_56%]">
            <div className="min-w-0 px-6 py-[29px] min-[681px]:col-start-2 min-[681px]:row-start-1 min-[681px]:px-[30px] min-[681px]:py-9 min-[901px]:px-[59px] min-[901px]:pb-[42px] min-[901px]:pt-[47px]">
              <p className="text-[11px] font-bold uppercase tracking-[1.55px] text-[#258399]">Email verification · Application access</p>
              <div className="my-5 flex size-[60px] items-center justify-center rounded-[16px] border border-[#d4e8ec] bg-[#eaf4f5] text-[#258399]">
                <Mail size={28} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h1 id="check-email-title" className="mb-2.5 text-2xl font-[650] leading-[1.2] tracking-[-0.9px] min-[681px]:text-[27px]">Check your email</h1>
              <p className="mb-[26px] max-w-[500px] text-[13px] leading-[1.55] text-[#667b85]">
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
                <Button type="button" variant="outline" size="sm" onClick={resend} isLoading={resending} className="min-h-[45px] gap-[7px] rounded-[7px] border-[#cddae0] px-[15px] font-[650] text-[#258399] hover:bg-[#f1f8f9]">
                  {!resending && <RotateCw size={14} aria-hidden="true" />}
                  {resending ? "Resending..." : "Resend email link"}
                </Button>
                <Link href={entryHref} className="px-1 py-2.5 text-center text-xs font-bold text-[#258399] hover:underline">
                  Use a different email address
                </Link>
              </div>
            </div>

            <aside aria-labelledby="check-email-help" className="min-w-0 border-t border-[#d9e8eb] relative overflow-hidden bg-[#eaf4f5] after:pointer-events-none after:absolute after:-bottom-[217px] after:-right-[220px] after:h-[380px] after:w-[380px] after:rounded-full after:border after:border-[rgba(45,154,183,0.15)] after:shadow-[0_0_0_36px_rgba(255,255,255,0.16),0_0_0_78px_rgba(255,255,255,0.1)] after:content-[''] [&>*]:relative [&>*]:z-[1] px-[25px] py-7 min-[681px]:col-start-1 min-[681px]:row-start-1 min-[681px]:border-t-0 min-[681px]:px-[26px] min-[681px]:py-[39px] min-[901px]:pb-[45px] min-[901px]:pl-12 min-[901px]:pr-[47px] min-[901px]:pt-[51px]">
              <p className="inline-flex items-center gap-2 rounded-full border border-[#cfe3e8] bg-white/70 px-3 py-1 text-[10px] font-bold uppercase tracking-[1.4px] text-[#258399]">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-[#2d9ab7]" />
                What happens next?
              </p>
              <h2 id="check-email-help" className="my-3 text-[26px] font-[650] leading-[1.18] tracking-[-1.35px] min-[681px]:my-[19px] min-[681px]:text-[30px] min-[901px]:text-[35px]">One secure link.<br /><span className="text-[#2d9ab7]">No password.</span></h2>
              <ul className="mt-6 grid grid-cols-1 gap-3">
                {tips.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="flex items-start gap-3 rounded-[10px] border border-[#d4e8ec] bg-white px-[14px] py-3 shadow-[0_2px_8px_rgba(19,55,70,0.04)]">
                    <span className="flex size-[33px] shrink-0 items-center justify-center rounded-[8px] bg-[#eaf4f5] text-[#216b7d]">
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
