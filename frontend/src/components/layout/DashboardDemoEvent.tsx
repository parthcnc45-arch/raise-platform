"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

export const dashboardDemoEvents = ["2026 Global Summit", "2025 LATAM"] as const;
type DemoEvent = (typeof dashboardDemoEvents)[number];

const DemoEventContext = createContext<{
  demoEvent: DemoEvent;
  setDemoEvent: (event: DemoEvent) => void;
} | null>(null);

export function DashboardDemoEventProvider({ children }: { children: ReactNode }) {
  const [demoEvent, setDemoEvent] = useState<DemoEvent>(dashboardDemoEvents[0]);
  return (
    <DemoEventContext.Provider value={{ demoEvent, setDemoEvent }}>
      {children}
    </DemoEventContext.Provider>
  );
}

export function useDashboardDemoEvent() {
  const context = useContext(DemoEventContext);
  if (!context) throw new Error("Dashboard demo event provider is required");
  return context;
}
