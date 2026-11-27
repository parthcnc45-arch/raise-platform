"use client";

import { useState, type FormEvent } from "react";
import { apiClient } from "@/utils/apiClient";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Toast from "@/components/ui/Toast";
import Pagination, { type PaginationProps } from "@/components/ui/Pagination";
import { CalendarDays, Check, LoaderCircle, Pencil, Plus, Target, CircleAlert } from "lucide-react";

export interface EventCycle {
  id: string;
  name: string;
  event_year: number;
  application_end_date?: string;
  is_active: boolean;
  application_count?: number;
}

interface EventCycleWorkspaceProps {
  events: EventCycle[];
  loading: boolean;
  loadError: boolean;
  selectedEventId: string;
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
    : date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
};

export default function EventCycleWorkspace({ events, loading, loadError, selectedEventId, yearFilter, availableYears, onYearChange, pagination, onRefresh }: EventCycleWorkspaceProps) {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: number; message: string; type: "success" | "error" } | null>(null);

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
      setToast({ id: Date.now(), message, type: "error" });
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
        setToast({ id: Date.now(), message: result.message || "Failed to save event cycle", type: "error" });
        return;
      }
      setForm(emptyForm());
      setErrors({});
      setEditingId(null);
      setToast({ id: Date.now(), message: result.message || (isEditing ? "Event cycle updated successfully" : "Event cycle created successfully"), type: "success" });
      if (isEditing) {
        window.dispatchEvent(new Event("event-updated"));
        onRefresh();
      } else {
        window.dispatchEvent(new Event("event-created"));
      }
    } catch (error: any) {
      setToast({ id: Date.now(), message: error?.message || "An error occurred while saving the event cycle", type: "error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {toast && <Toast key={toast.id} message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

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
            ) : events.map((event) => {
              const isSelected = event.id === selectedEventId;
              return (
                <div key={event.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{event.name}</p>
                      {isSelected && (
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
                    <button
                      type="button"
                      onClick={() => startEdit(event)}
                      aria-label={`Edit ${event.name}`}
                      title="Edit event"
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-md border text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 ${editingId === event.id ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-200"}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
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
