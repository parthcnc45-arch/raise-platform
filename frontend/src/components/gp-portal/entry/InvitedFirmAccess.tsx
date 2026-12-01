"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, LoaderCircle, LockKeyhole, TriangleAlert } from "lucide-react";
import { checkLinkSession, inspectApplicationLink, INVITATION_VERIFICATION_REQUIRED, MAGIC_LINK_USED, redeemApplicationLink, type AccessResult, type InvitationDetails } from "../verifyApplicationLink";
import GPEntryHeader from "./GPEntryHeader";

const steps = [
  { number: "01", title: "Identify the firm", detail: "Check for an existing application." },
  { number: "02", title: "Confirm authorized access", detail: "Only verified firm users should receive access." },
  { number: "03", title: "Continue the same application", detail: "No lost details and no duplicate records." },
];

// Colors and sizes follow the GP application entry screen so the public portal looks consistent.
const primary =
  "inline-flex h-[45px] items-center justify-center gap-2 rounded-[7px] border border-[#2d9ab7] bg-[#2d9ab7] px-5 text-[13px] font-[650] text-white transition-colors hover:bg-[#258399] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[rgba(45,154,183,0.3)] disabled:cursor-not-allowed disabled:opacity-70";
const secondary =
  "inline-flex h-[45px] items-center justify-center rounded-[7px] border border-[#cddae0] bg-white px-5 text-[13px] font-[650] text-[#258399] transition-colors hover:bg-[#f1f8f9] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[rgba(45,154,183,0.3)]";

const notices = {
  warning: "border-[#ead7ab] bg-[#fff9eb] text-[#77521b]",
  success: "border-[#bee0c9] bg-[#edf9f1] text-[#145a32]",
  error: "border-[#f4c6c2] bg-[#fff4f3] text-[#9b2e27]",
} as const;

function Notice({ tone, title, children }: { tone: keyof typeof notices; title: string; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-[13px] rounded-[9px] border px-[17px] py-[15px] text-[12.5px] leading-[1.55] shadow-[0_2px_8px_rgba(0,0,0,0.025)] ${notices[tone]}`}
    >
      <span aria-hidden="true" className="mt-px font-bold">{tone === "success" ? "✓" : "!"}</span>
      <div>
        <strong className="block text-[13px] font-[650]">{title}</strong>
        <p className="mt-1">{children}</p>
      </div>
    </div>
  );
}

type View =
  | { name: "loading" }
  | { name: "invited"; invitation?: InvitationDetails }
  | { name: "confirm"; invitation?: InvitationDetails }
  | { name: "used" }
  | { name: "mismatch" }
  | { name: "locked" }
  | { name: "rateLimited" }
  | { name: "accepted"; firmName?: string }
  | { name: "unavailable" }
  | { name: "expired" }
  | { name: "error"; message: string };

function toView(result: AccessResult): View {
  if (result.ok) return { name: "accepted", firmName: result.application.company };
  if (result.code === INVITATION_VERIFICATION_REQUIRED) return { name: "invited", invitation: result.invitation };
  if (result.code === "INVITATION_EMAIL_MISMATCH") return { name: "mismatch" };
  if (result.code === "INVITATION_LOCKED") return { name: "locked" };
  if (result.code === MAGIC_LINK_USED) return { name: "used" };
  if (result.status === 429) return { name: "rateLimited" };
  if (result.status === 410) return { name: "expired" };
  if (result.status === 403 || result.code === "INVITATION_UNAVAILABLE") return { name: "unavailable" };
  return { name: "error", message: result.message };
}

const heading = "mb-2.5 text-2xl font-[650] leading-[1.2] tracking-[-0.9px] min-[681px]:text-[27px]";
const lead = "mb-[22px] max-w-[500px] text-[13px] text-[#667b85]";
// Clean portal route. The invitation token never appears in portal URLs; the session cookie authenticates.
const PORTAL_OVERVIEW_PATH = "/gp-application/overview";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Page opened from the invitation email sent to a firm user (collaborator). The first time the link is used,
// the person confirms the invited email address; then the shared application opens.
export default function InvitedFirmAccess({ token }: { token: string }) {
  const router = useRouter();
  const [view, setView] = useState<View>({ name: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [busy, setBusy] = useState(false);
  const [firmName, setFirmName] = useState("");

  const verify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const value = email.trim();
    if (!value) return setFieldError("Please enter your email address.");
    if (!EMAIL_PATTERN.test(value)) return setFieldError("Enter a valid email address.");
    setFieldError("");
    setBusy(true);
    try {
      const result = await redeemApplicationLink(token, new AbortController().signal, value);
      const next = toView(result);
      if (next.name === "error") setFieldError(next.message);
      else setView(next);
    } catch {
      setFieldError("We could not reach the verification service. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  // Opening the page never uses the link up: it reads the session and the link status only. Mail scanners and
  // link previews cannot consume an invitation; signing in needs the email form or the confirm button.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    (async () => {
      const existing = await checkLinkSession(token, signal);
      if (signal.aborted) return;
      if (existing.ok) return setView(toView(existing));

      const status = await inspectApplicationLink(token, signal);
      if (signal.aborted) return;
      if (!status.ok) return setView(toView(status));
      if (status.invitation?.firmName) setFirmName(status.invitation.firmName);
      setView(status.requiresEmail ? { name: "invited", invitation: status.invitation } : { name: "confirm", invitation: status.invitation });
    })().catch(() => {
      if (!signal.aborted) {
        setView({ name: "error", message: "We could not reach the verification service. Check your connection and try again." });
      }
    });
    return () => controller.abort();
  }, [token, attempt]);

  // Once signed in, leave the token URL: the portal runs on the session cookie alone.
  useEffect(() => {
    if (view.name === "accepted") router.replace(PORTAL_OVERVIEW_PATH);
  }, [view.name, router]);

  const confirmSignIn = async () => {
    if (busy) return;
    setBusy(true);
    try {
      setView(toView(await redeemApplicationLink(token, new AbortController().signal)));
    } catch {
      setView({ name: "error", message: "We could not reach the verification service. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <GPEntryHeader />
      <main className="mx-auto mb-8 mt-6 w-full max-w-[1220px] px-3 sm:mt-[55px] sm:px-6">
        <div className="mb-[19px] text-xs text-[#71818b]">
          <Link href="/gp-portal" className="hover:underline">RAISE Portal</Link>
          <span className="font-semibold text-[#304b59]"> / Existing Firm &amp; Invitation</span>
        </div>

        <div className="grid overflow-hidden rounded-[15px] border border-[#d8e4e8] bg-white shadow-[0_14px_45px_rgba(19,55,70,0.055)] min-[901px]:grid-cols-[41%_59%]">
          <aside className="relative flex flex-col justify-between overflow-hidden bg-[#eaf4f5] px-[25px] py-7 after:pointer-events-none after:absolute after:-bottom-[217px] after:-right-[220px] after:h-[380px] after:w-[380px] after:rounded-full after:border after:border-[rgba(45,154,183,0.15)] after:shadow-[0_0_0_36px_rgba(255,255,255,0.16),0_0_0_78px_rgba(255,255,255,0.1)] after:content-[''] min-[681px]:px-[26px] min-[681px]:py-[39px] min-[901px]:min-h-[560px] min-[901px]:pb-[45px] min-[901px]:pl-12 min-[901px]:pr-[47px] min-[901px]:pt-[51px]">
            <div className="relative z-[1]">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#cfe3e8] bg-white/70 px-3 py-1 text-[10px] font-bold uppercase tracking-[1.4px] text-[#258399]">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-[#2d9ab7]" />
                Firm access
              </div>
              <h1 className="my-3 max-w-none text-[26px] font-[650] leading-[1.18] tracking-[-1.35px] min-[681px]:my-[19px] min-[681px]:max-w-[375px] min-[681px]:text-[30px] min-[901px]:text-[35px]">
                One firm.<br />
                <span className="text-[#2d9ab7]">One shared application.</span>
              </h1>
              <p className="max-w-none text-sm text-[#516e79] min-[681px]:max-w-[345px]">
                We help your team continue its existing application instead of starting a second one.
              </p>
            </div>
            <ol className="relative z-[1] mt-[49px] hidden gap-3 min-[681px]:grid">
              {steps.map((step) => (
                <li key={step.number} className="flex items-start gap-[13px] rounded-[10px] border border-[#d4e8ec] bg-white px-[14px] py-3 shadow-[0_2px_8px_rgba(19,55,70,0.04)]">
                  <span className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-[8px] bg-[#eaf4f5] text-xs font-bold text-[#258399]">{step.number}</span>
                  <div>
                    <strong className="mb-px block text-[13px] font-[650]">{step.title}</strong>
                    <span className="text-xs text-[#607985]">{step.detail}</span>
                  </div>
                </li>
              ))}
            </ol>
            <p className="relative z-[1] mt-[30px] flex items-center gap-2 text-xs text-[#607985]">
              <LockKeyhole size={14} aria-hidden="true" /> Your firm’s application data remains private.
            </p>
          </aside>

          <section aria-live="polite" className="min-w-0 px-6 py-[29px] min-[681px]:px-[30px] min-[681px]:py-9 min-[901px]:px-[59px] min-[901px]:pb-[42px] min-[901px]:pt-[47px]">
            {view.name === "loading" && (
              <div>
                <div aria-hidden="true" className="mb-5 grid size-[60px] place-items-center rounded-[16px] border border-[#d4e8ec] bg-[#eaf4f5] text-[#258399]">
                  <LoaderCircle className="animate-spin" />
                </div>
                <h2 className={heading}>Opening your invitation</h2>
                <p className={lead}>Checking your invitation and opening a secure session.</p>
              </div>
            )}

            {view.name === "invited" && (
              <form noValidate onSubmit={verify}>
                <h2 className={heading}>You have been invited to collaborate</h2>
                <p className={lead}>
                  A firm owner has invited you to work on an existing application{firmName ? ` for ${firmName}` : ""}{view.invitation?.eventName ? ` (${view.invitation.eventName})` : ""}. Verify the invitation using the intended email address.
                </p>
                <div className="mb-[22px]">
                  <Notice tone="warning" title="Invitation awaiting verification">
                    Use the email address that received the invitation. The firm’s application remains private until access is verified.
                  </Notice>
                </div>
                <label htmlFor="invitation-email" className="mb-1.5 block text-xs font-[650] text-[#304b59]">
                  Invitation email address <span className="text-[#b42318]">*</span>
                </label>
                <input
                  id="invitation-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => { setEmail(event.target.value); if (fieldError) setFieldError(""); }}
                  placeholder="you@yourfirm.com"
                  aria-invalid={fieldError ? true : undefined}
                  aria-describedby={fieldError ? "invitation-email-error" : undefined}
                  className={`h-11 w-full max-w-[460px] rounded-[7px] border bg-white px-3 text-[13px] text-[#283f48] outline-none transition-[border-color,box-shadow] placeholder:text-[#9cadb5] focus:border-[#2d9ab7] focus:shadow-[0_0_0_3px_rgba(45,154,183,0.15)] ${fieldError ? "border-[#b42318] bg-[#fffafa]" : "border-[#cddae0]"}`}
                />
                {fieldError && <p id="invitation-email-error" role="alert" className="mt-1.5 text-[11px] text-[#b42318]">{fieldError}</p>}
                <div className="mt-[22px] flex flex-wrap gap-3">
                  <button type="submit" disabled={busy} className={primary}>{busy ? "Verifying…" : "Verify my invitation"}</button>
                  <Link href="/gp-portal" className={secondary}>Back to application entry</Link>
                </div>
              </form>
            )}

            {view.name === "confirm" && (
              <div>
                <h2 className={heading}>You have been invited to collaborate</h2>
                <p className={lead}>
                  Your invitation{view.invitation?.firmName ? ` for ${view.invitation.firmName}` : ""} is valid. Select the button to sign in. For your security, this link works only once.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" disabled={busy} onClick={confirmSignIn} className={primary}>{busy ? "Signing in…" : "Sign in to application"}</button>
                  <Link href="/gp-portal" className={secondary}>Back to application entry</Link>
                </div>
              </div>
            )}

            {view.name === "used" && (
              <div>
                <h2 className={heading}>This link was already used</h2>
                <p className={lead}>For your security, a sign-in link works only once. Request another sign-in link to continue.</p>
                <div className="mb-[22px]">
                  <Notice tone="warning" title="Access not granted">No application information has been shared.</Notice>
                </div>
                <Link href="/gp-portal?mode=return" className={primary}>Request another email link</Link>
              </div>
            )}

            {view.name === "mismatch" && (
              <div>
                <h2 className={heading}>The invitation does not match this email</h2>
                <p className={lead}>This invitation belongs to a different email address. It cannot be used to open the shared application.</p>
                <div className="mb-[22px]">
                  <Notice tone="error" title="Access not granted">
                    Please use the invitation’s intended email or ask the firm owner to invite your own address.
                  </Notice>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button type="button" className={primary} onClick={() => { setEmail(""); setView({ name: "invited", invitation: { firmName } }); }}>Try the intended email</button>
                  <Link href="/gp-portal?mode=return" className={secondary}>Request access instead</Link>
                </div>
              </div>
            )}

            {view.name === "locked" && (
              <div>
                <h2 className={heading}>Too many attempts</h2>
                <p className={lead}>Verification is temporarily restricted. Please try again in a few minutes.</p>
                <Notice tone="error" title="Access paused">Repeated verification attempts with a different email address were detected.</Notice>
              </div>
            )}

            {view.name === "rateLimited" && (
              <div>
                <h2 className={heading}>Too many requests</h2>
                <p className={lead}>We received a lot of requests from your network. Please wait a few minutes and try again.</p>
                <div className="mb-[22px]">
                  <Notice tone="warning" title="Please try again shortly">Your invitation has not been affected.</Notice>
                </div>
                <button type="button" className={primary} onClick={() => { setView({ name: "loading" }); setAttempt((n) => n + 1); }}>Try again</button>
              </div>
            )}

            {view.name === "accepted" && (
              <div>
                <h2 className={heading}>Your invitation is verified</h2>
                <p className={lead}>You are now an authorized collaborator on the firm’s existing application.</p>
                <div className="mb-[22px]">
                  <Notice tone="success" title="Access verified">
                    The same application can now be opened with your approved firm permissions.
                  </Notice>
                </div>
                <dl className="mb-[22px] grid divide-y divide-[#dbe6e9] rounded-[9px] border border-[#dbe6e9] bg-[#f7fafb] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                  <div className="min-w-0 p-4"><dt className="text-[10px] font-bold uppercase text-[#657d88]">Firm</dt><dd className="mt-2 break-words text-xs font-semibold">{view.firmName || "Your firm"}</dd></div>
                  <div className="p-4"><dt className="text-[10px] font-bold uppercase text-[#657d88]">Access</dt><dd className="mt-2 text-xs font-semibold">Invited Firm User · Verified</dd></div>
                </dl>
                <Link href={PORTAL_OVERVIEW_PATH} className={primary}>
                  <Check size={14} aria-hidden="true" /> Continue to application overview <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            )}

            {view.name === "unavailable" && (
              <div>
                <div aria-hidden="true" className="mb-5 grid size-[60px] place-items-center rounded-[16px] border border-[#f4c6c2] bg-[#fff4f3] text-[#9b2e27]">
                  <TriangleAlert size={28} strokeWidth={1.5} />
                </div>
                <h2 className={heading}>This invitation cannot be used</h2>
                <p className={lead}>The invitation is unavailable or has been withdrawn. No application information has been shared.</p>
                <div className="mb-[22px]">
                  <Notice tone="error" title="Access not granted">
                    Ask the firm owner or RAISE for an authorized access path. Do not create another application.
                  </Notice>
                </div>
                <Link href="/gp-portal" className={primary}>Return to application entry</Link>
              </div>
            )}

            {view.name === "expired" && (
              <div>
                <h2 className={heading}>This invitation link has expired</h2>
                <p className={lead}>Ask the firm owner to resend your invitation, or request a new sign-in link.</p>
                <div className="mb-[22px]">
                  <Notice tone="warning" title="Access not granted">No application information has been shared.</Notice>
                </div>
                <Link href="/gp-portal?mode=return" className={primary}>Request another email link</Link>
              </div>
            )}

            {view.name === "error" && (
              <div>
                <h2 className={heading}>We could not open your invitation</h2>
                <p className={lead}>{view.message}</p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" className={primary} onClick={() => { setView({ name: "loading" }); setAttempt((n) => n + 1); }}>Try again</button>
                  <Link href="/gp-portal?mode=return" className={secondary}>Request another email link</Link>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
