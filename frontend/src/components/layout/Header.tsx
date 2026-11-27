"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { usePathname } from "next/navigation";
import { Menu, LogOut, ChevronDown } from "lucide-react";
import PageBreadcrumb from "@/components/common/PageBreadcrumb";
import { apiClient } from "@/utils/apiClient";
import { EVENT_CONTEXT_CHANGE_EVENT, EVENT_CONTEXT_STORAGE_KEY, getSelectedEventId, setSelectedEventId } from "@/utils/eventContext";
import { dashboardDemoEvents, useDashboardDemoEvent } from "./DashboardDemoEvent";

interface HeaderEvent {
  id: string;
  name: string;
  event_year: number;
  is_active: boolean;
}

interface HeaderProps {
  onToggleMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onToggleMobileMenu }) => {
  const pathname = usePathname();
  const isDashboard = pathname === "/";
  const { demoEvent, setDemoEvent } = useDashboardDemoEvent();
  const [userDropdown, setUserDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [userName, setUserName] = useState("Admin User");
  const [userEmail, setUserEmail] = useState("admin@raise.org");
  const [events, setEvents] = useState<HeaderEvent[]>([]);
  const [selectedEventId, setSelectedEventIdState] = useState("");
  const [eventsLoading, setEventsLoading] = useState(true);

  const loadEvents = useCallback(async (signal: AbortSignal) => {
    setEventsLoading(true);
    try {
      const response = await apiClient("/events?page=1&limit=1000", { signal });
      const result = await response.json();
      if (signal.aborted || !result.success) return;

      const availableEvents: HeaderEvent[] = result.data || [];
      setEvents(availableEvents);
      const storedId = getSelectedEventId();
      const selected = availableEvents.find((event) => event.id === storedId)
        || availableEvents.find((event) => event.is_active)
        || availableEvents[0];
      if (selected) {
        setSelectedEventIdState(selected.id);
        if (selected.id !== storedId) setSelectedEventId(selected.id);
      } else {
        setSelectedEventIdState("");
        window.localStorage.removeItem(EVENT_CONTEXT_STORAGE_KEY);
      }
    } catch (error) {
      if (!signal.aborted) console.error("Failed to load event cycles for the header selector:", error);
    } finally {
      if (!signal.aborted) setEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedUser = localStorage.getItem("user");
      if (storedUser) {
        try {
          const parsed = JSON.parse(storedUser);
          if (parsed.name) setUserName(parsed.name);
          if (parsed.email) setUserEmail(parsed.email);
        } catch (e) {
          console.error("Failed to parse user profile:", e);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (isDashboard) return;
    const controller = new AbortController();
    void loadEvents(controller.signal);

    const handleSelectionChange = (event: Event) => {
      const selectedId = (event as CustomEvent<{ eventId: string }>).detail?.eventId;
      if (selectedId) setSelectedEventIdState(selectedId);
    };
    const handleEventsUpdated = () => void loadEvents(controller.signal);
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === EVENT_CONTEXT_STORAGE_KEY) {
        setSelectedEventIdState(event.newValue || "");
        if (event.newValue) setSelectedEventId(event.newValue);
      }
    };

    window.addEventListener(EVENT_CONTEXT_CHANGE_EVENT, handleSelectionChange);
    window.addEventListener("event-created", handleEventsUpdated);
    window.addEventListener("event-updated", handleEventsUpdated);
    window.addEventListener("event-deleted", handleEventsUpdated);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      controller.abort();
      window.removeEventListener(EVENT_CONTEXT_CHANGE_EVENT, handleSelectionChange);
      window.removeEventListener("event-created", handleEventsUpdated);
      window.removeEventListener("event-updated", handleEventsUpdated);
      window.removeEventListener("event-deleted", handleEventsUpdated);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [isDashboard, loadEvents]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setUserDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getPageTitle = () => {
    if (pathname === "/") return "Dashboard";
    if (pathname.startsWith("/applications")) return "GP Applications";
    if (pathname.startsWith("/events")) return "Events";
    if (pathname.startsWith("/users")) return "Users Management";
    return "Raise Platform";
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/signin";
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200/90 bg-white/95 px-4 sm:px-6 backdrop-blur-md shadow-xs">
      {/* Left side: Hamburger and the active page breadcrumb */}
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <button
          onClick={onToggleMobileMenu}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
          aria-label="Toggle menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        {pathname.startsWith("/events") && <PageBreadcrumb pageTitle="Event Management" />}
      </div>

      {/* Right side: Event context and user profile */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <div className="relative min-w-0">
          <select
            aria-label="Select event cycle"
            title="Select event cycle"
            value={isDashboard ? demoEvent : selectedEventId}
            disabled={!isDashboard && (eventsLoading || events.length === 0)}
            onChange={(event) => {
              if (isDashboard) {
                const selection = dashboardDemoEvents.find((name) => name === event.target.value);
                if (selection) setDemoEvent(selection);
                return;
              }
              setSelectedEventIdState(event.target.value);
              setSelectedEventId(event.target.value);
            }}
            className="h-10 w-[min(42vw,12rem)] appearance-none truncate rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-8 text-xs font-medium text-slate-700 shadow-sm outline-none transition hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-wait disabled:bg-slate-50 sm:w-56"
          >
            {isDashboard ? dashboardDemoEvents.map((name) => (
              <option key={name} value={name}>{name}</option>
            )) : (
              <>
                {eventsLoading && <option value="">Loading events...</option>}
                {!eventsLoading && events.length === 0 && <option value="">No event cycles</option>}
                {events.map((event) => (
                  <option key={event.id} value={event.id}>{event.name}</option>
                ))}
              </>
            )}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        </div>

        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setUserDropdown(!userDropdown)}
            className="flex items-center gap-3 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100 transition-colors"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-blue-700 font-semibold text-sm">
              {userName.charAt(0).toUpperCase()}
            </div>
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold text-slate-800 leading-tight">
                {userName}
              </p>
              <p className="text-[11px] text-slate-500 leading-tight truncate max-w-[140px]">
                {userEmail}
              </p>
            </div>
            <ChevronDown className="h-4 w-4 text-slate-400" />
          </button>

          {userDropdown && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl z-50">
              <div className="px-3 py-2 border-b border-slate-100 sm:hidden">
                <p className="text-xs font-semibold text-slate-800">
                  {userName}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {userEmail}
                </p>
              </div>

              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
