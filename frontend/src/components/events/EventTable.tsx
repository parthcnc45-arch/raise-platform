"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/utils/apiClient";
import EventCycleWorkspace, { type EventCycle } from "./EventCycleWorkspace";
import { EVENT_CONTEXT_CHANGE_EVENT, getSelectedEventId } from "@/utils/eventContext";

const ITEMS_PER_PAGE = 5;

export default function EventTable() {
  const [events, setEvents] = useState<EventCycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [yearFilter, setYearFilter] = useState("");
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [selectedEventId, setSelectedEventIdState] = useState("");

  useEffect(() => {
    setSelectedEventIdState(getSelectedEventId() || "");
    const handleSelectionChange = (event: Event) => {
      const eventId = (event as CustomEvent<{ eventId: string }>).detail?.eventId;
      if (eventId) setSelectedEventIdState(eventId);
    };
    window.addEventListener(EVENT_CONTEXT_CHANGE_EVENT, handleSelectionChange);
    return () => window.removeEventListener(EVENT_CONTEXT_CHANGE_EVENT, handleSelectionChange);
  }, []);

  useEffect(() => {
    const handleCreated = () => {
      setCurrentPage(1);
      setRefreshKey((current) => current + 1);
    };
    window.addEventListener("event-created", handleCreated);
    return () => window.removeEventListener("event-created", handleCreated);
  }, []);

  useEffect(() => {
    let isCurrent = true;

    const fetchEvents = async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const response = await apiClient(
          `/events?page=${currentPage}&limit=${ITEMS_PER_PAGE}${yearFilter ? `&event_year=${yearFilter}` : ""}`
        );
        const result = await response.json();
        if (isCurrent && result.success) {
          const pageEvents: EventCycle[] = result.data || [];
          const pages = result.meta?.totalPages || 1;
          if (currentPage > pages) {
            setCurrentPage(pages);
            return;
          }
          setEvents(pageEvents);
          setAvailableYears(result.availableYears || []);
          setTotalPages(pages);
          setTotalRecords(result.meta?.totalRecords ?? pageEvents.length);
        } else if (isCurrent) {
          setLoadError(true);
        }
      } catch (error) {
        console.error("Error fetching event cycles:", error);
        if (isCurrent) setLoadError(true);
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    fetchEvents();
    return () => {
      isCurrent = false;
    };
  }, [refreshKey, currentPage, yearFilter]);

  const onRefresh = () => setRefreshKey((current) => current + 1);

  return (
    <div className="flex flex-1 flex-col space-y-6">
      <EventCycleWorkspace
        events={events}
        loading={loading}
        loadError={loadError}
        selectedEventId={selectedEventId}
        yearFilter={yearFilter}
        availableYears={availableYears}
        onYearChange={(year) => {
          setYearFilter(year);
          setCurrentPage(1);
        }}
        pagination={{ currentPage, totalPages, totalRecords, itemsPerPage: ITEMS_PER_PAGE, onPageChange: setCurrentPage }}
        onRefresh={onRefresh}
      />
    </div>
  );
}
