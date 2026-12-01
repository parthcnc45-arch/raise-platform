"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, CircleCheck, CircleAlert, CircleX, LoaderCircle, Mail, RotateCw, ShieldCheck, LockKeyhole, TriangleAlert } from "lucide-react";
import { checkLinkSession, inspectApplicationLink, MAGIC_LINK_USED, redeemApplicationLinkOnce, type AccessResult } from "../verifyApplicationLink";
import GPEntryHeader from "./GPEntryHeader";
import InvitedFirmAccess from "./InvitedFirmAccess";
import { CHECK_EMAIL_PATH, rememberEmailRequest } from "./emailRequest";

// Clean portal route. The sign-in token never appears in portal URLs; the session cookie authenticates.
const PORTAL_OVERVIEW_PATH = "/gp-application/overview";

const tips = [
  { icon: Mail, title: "Use your personal email link", detail: "Open the link from your RAISE application email. No password is required." },
  { icon: ShieldCheck, title: "Your firm access is checked", detail: "Your link is checked before your firm’s application opens." },
  { icon: RotateCw, title: "Resume your saved application", detail: "Return to the same application to continue your work." },
  { icon: LockKeyhole, title: "Protected access requests", detail: "Repeated verification attempts may be temporarily restricted." },
];

function getHeading(result: AccessResult | null) {
  if (!result) return "Checking your link";
  if (result.ok) return result.returning ? "Welcome back" : "You're signed in";
  if (result.status === 429) return "Too many attempts";
  return "Unable to verify your link";
}

const primary = "inline-flex items-center justify-center gap-2 rounded-[7px] bg-[#215f74] px-4 py-3 text-xs font-bold text-white hover:bg-[#174d60]";
const secondary = "inline-flex items-center justify-center rounded-[7px] border border-[#bdd4da] bg-white px-4 py-3 text-xs font-semibold text-[#215f74] hover:bg-[#f2f8f9]";

type AccessProblem = { kind: "expired" | "invalid" | "used" } | { kind: "service"; retry: () => void };

const problemCopy = {
  used: {
    eyebrow: "Application access help",
    heading: "This link was already used",
    summary: "For your security, a sign-in link works only once. Request another sign-in email to return to your application.",
    detail: "Your application information has not been opened.",
  },
  invalid: {
    eyebrow: "We could not verify this link",
    heading: "This link does not work",
    summary: "The sign-in link is invalid or has been changed. Your application information has not been opened.",
    detail: "Please request a new application access email.",
  },
  expired: {
    eyebrow: "Application access help",
    heading: "This link cannot be used",
    summary: "This sign-in link has expired. Please request another sign-in email to return to your application.",
    detail: "Your application information has not been opened. Use the email access process to continue.",
  },
  service: {
    eyebrow: "Temporary technical issue",
    heading: "We could not check your link",
    summary: "The verification service could not complete the request. Your application has not been opened.",
    detail: "Try checking the link again. You can open your application once verification succeeds.",
  },
};

function AccessProblemPanel({ problem }: { problem: AccessProblem }) {
  const serviceDown = problem.kind === "service";
  const copy = problemCopy[problem.kind];
  const isError = problem.kind !== "expired" && problem.kind !== "used";
  const Icon = isError ? CircleX : TriangleAlert;
  const actionStyle = "inline-flex min-h-[46px] items-center justify-center rounded-[7px] bg-[#2d9ab7] px-[18px] text-xs font-bold text-white hover:bg-[#258399]";
  return (
    <section aria-labelledby="unavailable-link-title" className="min-w-0 px-6 py-[29px] min-[681px]:col-start-2 min-[681px]:row-start-1 min-[681px]:px-[30px] min-[681px]:py-9 min-[901px]:px-[59px] min-[901px]:pb-[42px] min-[901px]:pt-[47px]">
      <p className="text-[11px] font-bold uppercase tracking-[1.55px] text-[#258399]">{copy.eyebrow}</p>
      <div aria-hidden="true" className={`my-5 grid size-[60px] place-items-center rounded-[16px] border ${isError ? "border-[#efc6c2] bg-[#fff5f4] text-[#9c332a]" : "border-[#cfe3e8] bg-[#ebf6f8] text-[#116076]"}`}>
        <Icon size={28} strokeWidth={1.5} />
      </div>
      <h1 id="unavailable-link-title" className="mb-2.5 text-2xl font-[650] leading-[1.2] tracking-[-0.9px] min-[681px]:text-[27px]">
        {copy.heading}
      </h1>
      <p className="mb-[22px] max-w-[500px] text-[13px] leading-[1.55] text-[#667b85]">
        {copy.summary}
      </p>
      <div role="alert" className={`flex items-start gap-[13px] rounded-[10px] border px-[19px] py-[18px] ${isError ? "border-[#efc6c2] bg-[#fff5f4]" : "border-[#cfe3e8] bg-[#edf5f6]"}`}>
        <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold text-white ${isError ? "bg-[#9c332a]" : "bg-[#116076]"}`}>!</span>
        <div>
          <strong className="mb-[3px] block text-sm">{serviceDown ? "Verification unavailable" : "Access not granted"}</strong>
          <p className={`text-[12.5px] leading-[1.65] ${isError ? "text-[#9c332a]" : "text-[#5d747e]"}`}>
            {copy.detail}
          </p>
        </div>
      </div>
      <div className="mt-[26px] flex flex-col gap-3 min-[621px]:flex-row min-[621px]:flex-wrap">
        {problem.kind === "service"
          ? <button type="button" onClick={problem.retry} className={actionStyle}>Retry verification</button>
          : <Link href="/gp-portal?mode=return" className={actionStyle}>Request another email link</Link>}
        <Link href={CHECK_EMAIL_PATH} className="inline-flex min-h-[46px] items-center justify-center rounded-[7px] border border-[#bdd4da] bg-white px-4 text-xs font-semibold text-[#116076] hover:bg-[#f1f8f9]">Back to email instructions</Link>
      </div>
    </section>
  );
}

export default function MagicLinkAccess({ token }: { token: string }) {
  const [result, setResult] = useState<AccessResult | null>(null);
  const [member, setMember] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Opening the link checks it and then signs the person in automatically (no extra button), as in the GP-03 wireframe.
  // A valid link is redeemed once; an expired, used or invalid one is reported without consuming anything.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    (async () => {
      const existing = await checkLinkSession(token, signal);
      if (signal.aborted) return;
      if (existing.ok) return setResult(existing);

      const status = await inspectApplicationLink(token, signal);
      if (signal.aborted) return;
      if (!status.ok) return setResult(status);
      if (status.kind === "member") return setMember(true);
      const redeemed = await redeemApplicationLinkOnce(token, attempt);
      if (!signal.aborted) setResult(redeemed);
    })().catch(() => {
      if (!signal.aborted) {
        setResult({ ok: false, status: 0, message: "We could not reach the verification service. Check your connection and try again." });
      }
    });
    return () => controller.abort();
  }, [token, attempt]);

  // Once signed in, show the confirmation screen and take the token out of the address bar right away.
  // The workspace only opens when the person selects "Continue to application"; the portal runs on the session cookie.
  useEffect(() => {
    if (result?.ok) window.history.replaceState(window.history.state, "", PORTAL_OVERVIEW_PATH);
  }, [result]);

  const retry = () => {
    setResult(null);
    setAttempt((previous) => previous + 1);
  };

  // Firm users (collaborators) open an invitation link: show the invitation screens instead of the sign-in ones.
  // Older invitation emails used this page, so firm users are still shown the invitation screens here.
  if (member || (result && !result.ok && result.code === "INVITATION_UNAVAILABLE")) {
    return <InvitedFirmAccess token={token} />;
  }

  let problem: AccessProblem | undefined;
  if (result && !result.ok) {
    if (result.status === 0 || result.status >= 500) problem = { kind: "service", retry };
    else if (result.code === MAGIC_LINK_USED) problem = { kind: "used" };
    else if (result.status === 403 || result.status === 410) problem = { kind: result.status === 410 ? "expired" : "invalid" };
  }

  return (
    <>
      <GPEntryHeader />
      <main className="mx-auto mb-[38px] mt-5 w-full max-w-[1220px] px-3 min-[681px]:mt-[35px] min-[681px]:px-6 min-[901px]:mt-[58px]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-xs min-[681px]:mb-[19px]">
          <nav aria-label="Breadcrumb" className="text-[#71818b]">
            <Link href="/gp-portal" className="hover:underline">RAISE Portal</Link>
            <span className="font-semibold text-[#304b59]"> / GP Application / Magic-Link Access</span>
          </nav>
        </div>
        <div className="flex flex-col overflow-hidden rounded-[15px] border border-[#d8e4e8] bg-white shadow-[0_14px_45px_rgba(19,55,70,0.055)] min-[681px]:grid min-[681px]:min-h-[604px] min-[681px]:grid-cols-[40%_60%] min-[901px]:grid-cols-[44%_56%]">
          {problem ? <AccessProblemPanel problem={problem} /> : (
            <section aria-live="polite" className="min-w-0 px-6 py-[29px] min-[681px]:col-start-2 min-[681px]:row-start-1 min-[681px]:px-[30px] min-[681px]:py-9 min-[901px]:px-[59px] min-[901px]:pb-[42px] min-[901px]:pt-[47px]">
              <p className="text-[11px] font-bold uppercase tracking-[1.55px] text-[#258399]">
                {result?.ok ? "Application access confirmed" : !result ? "Checking your access" : "Application access"}
              </p>
              <div className="my-5 flex size-[60px] items-center justify-center rounded-[16px] border border-current/15 bg-current/5" style={{ color: result?.ok ? "#278154" : "#296477" }}>
                {!result ? <LoaderCircle size={34} className="animate-spin" /> : result.ok ? <CircleCheck size={34} /> : <CircleAlert size={34} />}
              </div>
              <h1 className="mb-2.5 text-2xl font-[650] leading-[1.2] tracking-[-0.9px] min-[681px]:text-[27px]">{getHeading(result)}</h1>
              {!result && (
                <>
                  <p className="mt-3 text-sm leading-6 text-[#5d747e]">We are verifying your personal application link and access rights.</p>
                  <div role="status" aria-live="polite" className="my-6 flex items-start gap-3 rounded-[9px] border border-[#d4e8ec] bg-[#f3f8f9] p-5">
                    <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-[#296477] text-sm font-bold leading-none text-white">…</span>
                    <div><strong>Verification in progress</strong><p className="mt-1 text-xs text-[#5d747e]">The application is not displayed until the link and authorized user checks finish.</p></div>
                  </div>
                  <dl className="grid divide-y divide-[#dbe6e9] rounded-[9px] border border-[#dbe6e9] bg-[#f7fafb] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    <div className="min-w-0 p-4"><dt className="text-[10px] font-bold uppercase text-[#657d88]">Application</dt><dd className="mt-2 break-words text-xs font-semibold">Not available until verified</dd></div>
                    <div className="p-4"><dt className="text-[10px] font-bold uppercase text-[#657d88]">What’s next?</dt><dd className="mt-2 text-xs font-semibold">Waiting for verification</dd></div>
                  </dl>
                </>
              )}
              {result?.ok && (
                <>
                  <p className="mt-3 text-sm leading-6 text-[#5d747e]">Your personal link has been verified. Your firm’s RAISE application is ready to open.</p>
                  <div className="my-6 flex items-start gap-3 rounded-[9px] border border-[#c5e4d2] bg-[#f3faf6] p-5">
                    <Check className="size-7 shrink-0 rounded-full bg-[#278154] p-1.5 text-white" />
                    <div><strong>Access verified</strong><p className="mt-1 text-xs text-[#5d747e]">You have access to this firm’s application workspace.</p></div>
                  </div>
                  <dl className="grid divide-y divide-[#dbe6e9] rounded-[9px] border border-[#dbe6e9] bg-[#f7fafb] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    <div className="min-w-0 p-4"><dt className="text-[10px] font-bold uppercase text-[#657d88]">Application</dt><dd className="mt-2 break-words text-xs font-semibold">{result.application.company || "Your firm"} · {result.returning ? "Existing application" : "New application"}</dd></div>
                    <div className="p-4"><dt className="text-[10px] font-bold uppercase text-[#657d88]">What’s next?</dt><dd className="mt-2 text-xs font-semibold">{result.returning ? "Resume your application" : "Begin completing application"}</dd></div>
                  </dl>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link href={PORTAL_OVERVIEW_PATH} className={primary}>Continue to application <ArrowRight size={14} /></Link>
                    <Link href={CHECK_EMAIL_PATH} className={secondary} onClick={() => {
                      if (result.application.email) rememberEmailRequest({ email: result.application.email, applicationId: result.application.id, mode: result.returning ? "return" : "new" });
                    }}>Back to email instructions</Link>
                  </div>
                  <p className="mt-5 rounded-lg border border-[#d9e8eb] bg-[#f7fafb] p-3 text-xs text-[#315868]"><strong>Next step:</strong> Select Continue to open your application workspace, with your saved information ready.</p>
                </>
              )}
              {result && !result.ok && (
                <>
                  <p role="alert" className="my-6 rounded-lg border border-[#ead7ab] bg-[#fff9eb] p-4 text-sm text-[#77521b]">{result.message}</p>
                  <div className="flex flex-wrap gap-3">
                    <Link href="/gp-portal?mode=return" className={primary}>Request another email link</Link>
                    <button type="button" onClick={retry} className={secondary}>Try again</button>
                  </div>
                </>
              )}
            </section>
          )}
          <aside className="flex flex-col border-t border-[#d9e8eb] relative overflow-hidden bg-[#eaf4f5] after:pointer-events-none after:absolute after:-bottom-[217px] after:-right-[220px] after:h-[380px] after:w-[380px] after:rounded-full after:border after:border-[rgba(45,154,183,0.15)] after:shadow-[0_0_0_36px_rgba(255,255,255,0.16),0_0_0_78px_rgba(255,255,255,0.1)] after:content-[''] [&>*]:relative [&>*]:z-[1] px-[25px] py-7 min-[681px]:col-start-1 min-[681px]:row-start-1 min-[681px]:border-t-0 min-[681px]:px-[26px] min-[681px]:py-[39px] min-[901px]:pb-[45px] min-[901px]:pl-12 min-[901px]:pr-[47px] min-[901px]:pt-[51px]">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-[#cfe3e8] bg-white/70 px-3 py-1 text-[10px] font-bold uppercase tracking-[1.4px] text-[#258399]">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[#2d9ab7]" />
              How access works
            </p>
            <h2 className="my-3 text-[26px] font-[650] leading-[1.18] tracking-[-1.35px] min-[681px]:my-[19px] min-[681px]:text-[30px] min-[901px]:text-[35px]">One personal link.<br /><span className="text-[#2d9ab7]">Controlled firm access.</span></h2>
            <ul className="my-2 grid gap-3">
              {tips.map(({ icon: Icon, title, detail }) => (
                <li key={title} className="flex items-start gap-3 rounded-[10px] border border-[#d4e8ec] bg-white px-[14px] py-3 shadow-[0_2px_8px_rgba(19,55,70,0.04)]">
                  <span className="rounded-[8px] bg-[#eaf4f5] p-2 text-[#216b7d]"><Icon size={16} /></span>
                  <div><strong className="text-[13px]">{title}</strong><p className="mt-1 text-xs leading-5 text-[#63808c]">{detail}</p></div>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-7"><p className="rounded-lg border border-[#d9e8eb] bg-white p-4 text-xs text-[#315868]">Having trouble accessing your application? <Link className="font-semibold underline" href="/gp-portal?mode=return">Request another link</Link>.</p></div>
          </aside>
        </div>
      </main>
    </>
  );
}
