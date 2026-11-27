"use client";

import { useState, type FormEvent } from "react";
import { apiClient } from "@/utils/apiClient";
import Button from "@/components/ui/Button";
import ConfirmModal from "@/components/ui/ConfirmModal";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Toast from "@/components/ui/Toast";
import Pagination, { type PaginationProps } from "@/components/ui/Pagination";
import { CalendarDays, Check, LoaderCircle, Pencil, Plus, Target, CircleAlert, Trash2 } from "lucide-react";

export interface EventCycle {
  id: string;
  name: string;
  event_year: number;
  application_end_date?: string;
  is_active: boolean;
  is_selected?: boolean;
  application_count?: number;
}

interface EventCycleWorkspaceProps {
  events: EventCycle[];
  loading: boolean;
  loadError: boolean;
  yearFilter: string;
  availableYears: number[];
  onYearChange: (year: string) => void;
  pagination: PaginationProps;
  onRefresh: () => void;
}

const emptyForm = () => ({
  name: "",
  event_year: new Date().getFullYear().toString(),
  application_end_date: "",
});

const formatDate = (value?: string) => {
  if (!value) return "Not set";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not set"
    : date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
};

export default function EventCycleWorkspace({ events, loading, loadError, yearFilter, availableYears, onYearChange, pagination, onRefresh }: EventCycleWorkspaceProps) {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectingIntakeId, setSelectingIntakeId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eventToDelete, setEventToDelete] = useState<EventCycle | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error") => {
    setToast((current) => ({ id: (current?.id ?? 0) + 1, message, type }));
  };

  const update = (name: keyof ReturnType<typeof emptyForm>, value: string) => {
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  };

  const startEdit = (event: EventCycle) => {
    setEditingId(event.id);
    setErrors({});
    setForm({
      name: event.name,
      event_year: String(event.event_year),
      application_end_date: event.application_end_date ? event.application_end_date.slice(0, 10) : "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setErrors({});
    setForm(emptyForm());
  };

  const selectForGpIntake = async (event: EventCycle) => {
    setSelectingIntakeId(event.id);
    try {
      const response = await apiClient(`/events/${event.id}/gp-intake`, { method: "PUT" });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        showToast(result?.message || "Could not update the GP intake event.", "error");
        return;
      }

      onRefresh();
      showToast(result.message, "success");
    } catch {
      showToast("Could not update the GP intake event.", "error");
    } finally {
      setSelectingIntakeId(null);
    }
  };

  const deleteEvent = async () => {
    if (!eventToDelete || isDeleting) return;
    setIsDeleting(true);

    try {
      const response = await apiClient(`/events/${eventToDelete.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        showToast(result?.message || "Could not delete the event cycle.", "error");
        return;
      }

      if (editingId === eventToDelete.id) cancelEdit();
      onRefresh();
      window.dispatchEvent(new Event("event-deleted"));
      showToast(result.message || "Event cycle deleted.", "success");
    } catch {
      showToast("Could not delete the event cycle.", "error");
    } finally {
      setIsDeleting(false);
      setEventToDelete(null);
    }
  };

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!form.name.trim()) nextErrors.name = "Event name is required.";
    else if (form.name.trim().length < 2 || form.name.trim().length > 25) nextErrors.name = "Event name must be between 2 and 25 characters.";
    const year = Number(form.event_year);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) nextErrors.event_year = "Enter a valid event year between 1900 and 2100.";
    if (!form.application_end_date) nextErrors.application_end_date = "Application deadline is required.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const message = Object.values(nextErrors)[0];
      showToast(message, "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const isEditing = editingId !== null;
      const response = await apiClient(isEditing ? `/events/${editingId}` : "/events", {
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          event_year: Number(form.event_year),
          application_end_date: form.application_end_date,
        }),
      });
      const result = await response.json();
      if (!result.success) {
        if (response.status === 409) setErrors((current) => ({ ...current, name: result.message }));
        showToast(result.message || "Failed to save event cycle", "error");
        return;
      }
      setForm(emptyForm());
      setErrors({});
      setEditingId(null);
      showToast(result.message || (isEditing ? "Event cycle updated successfully" : "Event cycle created successfully"), "success");
      if (isEditing) {
        window.dispatchEvent(new Event("event-updated"));
        onRefresh();
      } else {
        window.dispatchEvent(new Event("event-created"));
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : "An error occurred while saving the event cycle", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {toast && <Toast key={toast.id} message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      {eventToDelete && (
        <ConfirmModal
          isOpen
          title="Delete event cycle?"
          message={`This permanently deletes "${eventToDelete.name}".${eventToDelete.is_selected ? " New GP applications will close until another cycle is selected." : ""}`}
          confirmText="Delete"
          isLoading={isDeleting}
          onConfirm={deleteEvent}
          onClose={() => {
            if (!isDeleting) setEventToDelete(null);
          }}
        />
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Existing event cycles</h2>
            <div className="w-36 shrink-0">
              <Select
                aria-label="Filter by event year"
                value={yearFilter}
                onChange={(e) => onYearChange(e.target.value)}
                className="py-1.5 text-xs"
              >
                <option value="">All years</option>
                {availableYears.map((year) => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </Select>
            </div>
          </div>
          <div className="divide-y divide-slate-100 px-5">
            {loading ? (
              <div className="space-y-3 py-6" role="status" aria-label="Loading event cycles">
                <div className="h-3 w-full animate-pulse rounded-full bg-slate-100" />
                <div className="h-3 w-2/3 animate-pulse rounded-full bg-slate-100" />
                <div className="h-3 w-full animate-pulse rounded-full bg-slate-100" />
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center px-6 py-12 text-center" role="alert">
                <CircleAlert className="h-6 w-6 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-900">Unable to load this section</p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                  Event cycles could not be loaded from the server. Please try again.
                </p>
              </div>
            ) : events.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <Target className="h-6 w-6 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-900">
                  {yearFilter ? "No records match this view" : "No event cycles yet"}
                </p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                  {yearFilter
                    ? `There are no event cycles for ${yearFilter}. Try another year or return to the default view.`
                    : "Create your first event cycle using the form to begin."}
                </p>
                {yearFilter && (
                  <Button type="button" variant="outline" className="mt-4" onClick={() => onYearChange("")}>
                    Return to default view
                  </Button>
                )}
              </div>
            ) : events.map((event) => (
                <div key={event.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{event.name}</p>
                      {event.is_selected && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-100 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                          <Check className="h-3 w-3" /> Selected
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {event.event_year} <span className="px-1 text-slate-300">·</span> Application deadline {formatDate(event.application_end_date)} <span className="px-1 text-slate-300">·</span> {event.application_count ?? 0} applications
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 self-start sm:self-center">
                    {event.is_active && event.is_selected === false && (
                      <button
                        type="button"
                        onClick={() => void selectForGpIntake(event)}
                        disabled={selectingIntakeId !== null}
                        aria-label={`Use ${event.name} for GP intake`}
                        className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                      >
                        {selectingIntakeId === event.id ? "Selecting..." : "Use for GP intake"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startEdit(event)}
                      aria-label={`Edit ${event.name}`}
                      title="Edit event"
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-md border text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 ${editingId === event.id ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-200"}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEventToDelete(event)}
                      disabled={isSubmitting || isDeleting || selectingIntakeId !== null}
                      aria-label={`Delete ${event.name}`}
                      title="Delete event"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
            ))}
          </div>
          {!loadError && pagination.totalRecords > pagination.itemsPerPage && <Pagination {...pagination} />}
        </section>

        <section className="rounded-2xl border border-slate-200/90 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">{editingId ? "Edit event cycle" : "Create a new event cycle"}</h2>
            <CalendarDays className="h-4 w-4 text-slate-400" />
          </div>
          <form onSubmit={create} noValidate className="space-y-4 p-5">
            <Input label="Event name" name="name" value={form.name} onChange={(e) => update("name", e.target.value)} maxLength={25} minLength={2} error={errors.name} required />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Event year" name="event_year" type="number" min={1900} max={2100} value={form.event_year} onChange={(e) => update("event_year", e.target.value)} error={errors.event_year} required />
              <Input label="Application deadline" name="application_end_date" type="date" value={form.application_end_date} onChange={(e) => update("application_end_date", e.target.value)} error={errors.application_end_date} required />
            </div>

            {!editingId && (
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs leading-relaxed text-slate-600">
                New event cycles start without applications. Returning-firm prefill is shown in the reference workflow but is not connected yet; 2026 legacy data migration is not assumed.
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" className="gap-2" disabled={isSubmitting}>
                {isSubmitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {isSubmitting ? "Saving..." : editingId ? "Save Changes" : "Create Event Cycle"}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" onClick={cancelEdit} disabled={isSubmitting}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
