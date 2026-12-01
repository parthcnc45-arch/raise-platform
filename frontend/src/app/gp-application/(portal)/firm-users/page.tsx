"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Send } from "lucide-react";
import { apiClient } from "@/utils/apiClient";

type Member = { id: string; email: string; addedAt: string; accessed: boolean; lastAccessedAt: string | null };
type Notice = { tone: "success" | "warning" | "error"; text: string };
const noticeStyles: Record<Notice["tone"], string> = {
  success: "border-[#2d9ab7]/30 bg-[#ebf6f8] text-[#116076]",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  error: "border-rose-200 bg-rose-50 text-rose-700",
};
type FirmUsersData ={ canManage: boolean; owner: { name: string; email: string }; members: Member[] };

const card = "overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm";
const cardHead = "border-b border-slate-100 px-5 py-4 sm:px-6";
const cardBody = "p-5 sm:p-6";
const input =
  "mt-2 w-full rounded-xl border px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-2";

function initials(value: string) {
  const parts = value.split(/[\s@.]+/).filter(Boolean).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase()).join("") || "GP";
}

export default function FirmUsersPage() {
  const [data, setData] = useState<FirmUsersData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [accessType, setAccessType] = useState("Invited Firm User");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<Member | null>(null);

  // Fetching is separate from applying the result, so the effect below only updates state from a promise callback.
  const fetchFirmUsers = useCallback(async (signal?: AbortSignal): Promise<{ data: FirmUsersData } | { error: string } | null> => {
    try {
      const response = await apiClient("/gp-applications/session/firm-users", { signal });
      const body = await response.json().catch(() => null);
      if (response.ok && body?.success) return { data: body.data };
      return { error: body?.message || "We could not load firm users. Please try again." };
    } catch {
      return signal?.aborted ? null : { error: "We could not reach the server. Please try again." };
    }
  }, []);

  const applyFirmUsers = useCallback((result: { data: FirmUsersData } | { error: string } | null) => {
    if (!result) return;
    if ("data" in result) {
      setData(result.data);
      setLoadError("");
    } else {
      setLoadError(result.error);
    }
  }, []);

  const load = useCallback(async (signal?: AbortSignal) => {
    applyFirmUsers(await fetchFirmUsers(signal));
  }, [fetchFirmUsers, applyFirmUsers]);

  useEffect(() => {
    const controller = new AbortController();
    fetchFirmUsers(controller.signal).then((result) => {
      if (!controller.signal.aborted) applyFirmUsers(result);
    });
    return () => controller.abort();
  }, [fetchFirmUsers, applyFirmUsers]);

  const sendInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const normalized = inviteEmail.trim().toLowerCase();
    setNotice(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return setError("Please enter a valid email address.");
    if (!accessType) return setError("Select an access type");

    setBusy(true);
    try {
      const response = await apiClient("/gp-applications/session/firm-users", {
        method: "POST",
        body: JSON.stringify({ email: normalized }),
      });
      const body = await response.json().catch(() => null);
      if (response.ok && body?.success) {
        setInviteEmail("");
        setError("");
        setNotice({ tone: "success", text: body.message || `Invitation sent to ${normalized}.` });
        await load();
      } else if (response.status === 409) {
        // Duplicate invitation: the person already has access or a pending invitation.
        setError(body?.message || "This person already has access or a pending invitation.");
        setNotice({ tone: "warning", text: "Duplicate invitation. No new invitation was sent." });
      } else if (response.status === 400) {
        setError(body?.message || "Please enter a valid email address.");
      } else {
        setNotice({ tone: "error", text: body?.message || "We could not send the invitation. Please try again." });
      }
    } catch {
      setNotice({ tone: "error", text: "We could not reach the server. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  const resend = async (member: Member) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const response = await apiClient(`/gp-applications/session/firm-users/${member.id}/resend`, { method: "POST" });
      const body = await response.json().catch(() => null);
      setNotice(
        response.ok && body?.success
          ? { tone: "success", text: body.message }
          : { tone: "error", text: body?.message || "We could not send the link. Please try again." },
      );
    } catch {
      setNotice({ tone: "error", text: "We could not reach the server. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  // Revoking a pending invitation and removing an active user use the same endpoint.
  const removeMember = async (member: Member) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const response = await apiClient(`/gp-applications/session/firm-users/${member.id}`, { method: "DELETE" });
      const body = await response.json().catch(() => null);
      if (response.ok && body?.success) {
        setNotice({
          tone: "success",
          text: member.accessed ? `${member.email} no longer has access.` : `Invitation revoked for ${member.email}.`,
        });
        await load();
      } else {
        setNotice({ tone: "error", text: body?.message || "We could not update this firm user. Please try again." });
      }
    } catch {
      setNotice({ tone: "error", text: "We could not reach the server. Please try again." });
    } finally {
      setPendingRemoval(null);
      setBusy(false);
    }
  };

  const confirmRemove = () => {
    if (pendingRemoval) removeMember(pendingRemoval);
  };

  const canManage = data?.canManage ?? false;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[1.1px] text-[#116076]">Firm access</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Manage Firm Users</h1>
          <p className="mt-1 text-sm text-slate-500">Invite authorized collaborators to work on the same firm application.</p>
        </div>
        <span className="rounded-full bg-[#ebf6f8] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[1.1px] text-[#116076]">GP Workspace</span>
      </header>

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} aria-live="polite" className={`rounded-xl border px-4 py-3 text-xs font-medium ${noticeStyles[notice.tone]}`}>
          {notice.text}
        </p>
      )}

      <section className={card}>
        <div className={cardHead}>
          <h2 className="text-sm font-bold text-slate-900">People with Application Access</h2>
        </div>
        <div className={cardBody}>
          <p className="text-xs leading-5 text-slate-500">
            Only authorized firm users can open the shared application. This page shows the current owner and invited collaborators.
          </p>
          {loadError ? (
            <p role="alert" className="mt-4 text-xs font-medium text-red-600">{loadError}</p>
          ) : !data ? (
            <p className="mt-4 text-xs text-slate-500">Loading firm users…</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
              <li className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ebf6f8] text-xs font-bold text-[#116076]">{initials(data.owner.name || data.owner.email)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-900">{data.owner.name}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{data.owner.email}</p>
                </div>
                <span className="rounded-full bg-[#ebf6f8] px-2.5 py-1 text-[10px] font-bold text-[#116076]">Firm Owner</span>
              </li>
              {data.members.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">{initials(member.email)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-900">{member.email}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{member.accessed ? "Has opened the application" : "Pending"}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${member.accessed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{member.accessed ? "Active" : "Invited"}</span>
                  {canManage && (
                    <>
                      <button type="button" disabled={busy} onClick={() => resend(member)} className="text-[11px] font-semibold text-[#116076] transition hover:underline disabled:opacity-50">Resend link</button>
                      {member.accessed ? (
                        <button type="button" disabled={busy} onClick={() => setPendingRemoval(member)} className="text-[11px] font-semibold text-red-600 transition hover:underline disabled:opacity-50">Remove</button>
                      ) : (
                        <button type="button" disabled={busy} onClick={() => removeMember(member)} className="text-[11px] font-semibold text-red-600 transition hover:underline disabled:opacity-50">Revoke</button>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {data && (
        <section className={card}>
          <div className={cardHead}>
            <h2 className="text-sm font-bold text-slate-900">Invite a Team Member</h2>
          </div>
          <form noValidate onSubmit={sendInvite} className={cardBody}>
            {!canManage && (
              <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-5 text-rose-700">
                Restricted view: only the firm owner can invite or remove firm users.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="invite-email" className="block text-xs font-semibold text-slate-700">
                  Colleague’s email address <span className="text-red-600">*</span>
                </label>
                <input
                  id="invite-email"
                  type="email"
                  value={inviteEmail}
                  onChange={(event) => { setInviteEmail(event.target.value); if (error) setError(""); }}
                  placeholder="colleague@yourfirm.com"
                  disabled={!canManage}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "invite-email-error" : undefined}
                  className={`${input} ${error ? "border-rose-400 focus:border-rose-500 focus:ring-rose-100" : "border-slate-200 focus:border-[#2d9ab7] focus:ring-[#2d9ab7]/20"}`}
                />
                {error && <p id="invite-email-error" role="alert" className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
              </div>
              <div>
                <label htmlFor="invite-role" className="block text-xs font-semibold text-slate-700">Access type</label>
                <select
                  id="invite-role"
                  value={accessType}
                  disabled={!canManage}
                  onChange={(event) => setAccessType(event.target.value)}
                  className={`${input} border-slate-200 bg-white focus:border-[#2d9ab7] focus:ring-[#2d9ab7]/20 disabled:bg-slate-50 disabled:text-slate-400`}
                >
                  <option value="">Select an option</option>
                  <option value="Invited Firm User">Invited Firm User</option>
                </select>
              </div>
            </div>
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
              Invitations are approved. Whether invited users can submit the application, change consent, or invite others requires a role-permissions decision.
            </p>
            <button type="submit" disabled={busy || !canManage} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#2d9ab7] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#258399] disabled:cursor-not-allowed disabled:opacity-60">
              <Send className="h-4 w-4" /> {busy ? "Sending…" : "Send invitation"}
            </button>
          </form>
        </section>
      )}

      <section className={card}>
        <div className={cardHead}>
          <h2 className="text-sm font-bold text-slate-900">Ownership and Support</h2>
        </div>
        <div className={cardBody}>
          <p className="text-xs leading-5 text-slate-600">
            You can collaborate on the same firm application. If the primary owner must change, contact RAISE. Ownership transfer is handled by an authorized Admin.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap justify-between gap-3">
        <Link href="/gp-application/overview" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50">
          <ArrowLeft className="h-4 w-4" /> Application overview
        </Link>
      </div>

      {pendingRemoval && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={(event) => event.target === event.currentTarget && setPendingRemoval(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="remove-firm-user-title" className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 id="remove-firm-user-title" className="text-lg font-bold text-slate-900">Remove firm user?</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              <span className="font-semibold text-slate-700">{pendingRemoval.email}</span> will lose access to this application right away.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setPendingRemoval(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
              <button type="button" disabled={busy} onClick={confirmRemove} className="rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60">Remove user</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
