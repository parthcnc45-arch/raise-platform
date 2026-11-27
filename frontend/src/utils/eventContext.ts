export const EVENT_CONTEXT_STORAGE_KEY = "raise_selected_event_id";
export const EVENT_CONTEXT_CHANGE_EVENT = "raise-event-selection-changed";

export function getSelectedEventId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(EVENT_CONTEXT_STORAGE_KEY);
}

export function setSelectedEventId(eventId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(EVENT_CONTEXT_STORAGE_KEY, eventId);
  window.dispatchEvent(new CustomEvent(EVENT_CONTEXT_CHANGE_EVENT, { detail: { eventId } }));
}
