"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { DashboardDemoEventProvider } from "./DashboardDemoEvent";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  useEffect(() => {
    // Check if token exists in localStorage
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) {
      router.push("/signin");
    } else {
      setIsCheckingAuth(false);
    }
  }, [router]);

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <DashboardDemoEventProvider>
      <div className="flex min-h-screen bg-slate-50 text-slate-900">
        <Sidebar
          isOpen={isSidebarOpen}
          setIsOpen={setIsSidebarOpen}
          isMobileOpen={isMobileOpen}
          setIsMobileOpen={setIsMobileOpen}
        />

        <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
          <Header onToggleMobileMenu={() => setIsMobileOpen(true)} />
          <main className="flex flex-1 flex-col overflow-y-auto p-4 md:p-6 2xl:p-8">
            <div className="flex flex-1 flex-col w-full">{children}</div>
          </main>
        </div>
      </div>
    </DashboardDemoEventProvider>
  );
}
