"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import Logo from "@/components/common/Logo";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowRightLeft,
  BadgeCheck,
  CalendarDays,
  ChevronLeft,
  ChevronDown,
  FileBarChart,
  FilePenLine,
  FileSearch,
  FileText,
  FolderOpen,
  History,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Send,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/utils";

interface SidebarProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  isMobileOpen: boolean;
  setIsMobileOpen: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  setIsOpen,
  isMobileOpen,
  setIsMobileOpen,
}) => {
  const pathname = usePathname();

  const isUsersActive = pathname.startsWith("/users");
  const isRolesActive = pathname.startsWith("/roles");
  const isAdminActive = isUsersActive || isRolesActive;
  const [isAdminExpanded, setIsAdminExpanded] = useState(isAdminActive);

  // Automatically expand Administration when Users or Roles route is active
  useEffect(() => {
    if (isAdminActive) {
      setIsAdminExpanded(true);
    }
  }, [isAdminActive]);

  const menuGroups = [
    {
      title: "Overview",
      items: [{ id: "AD-01", name: "Admin Dashboard", href: "/", icon: LayoutDashboard }],
    },
    {
      title: "Applications",
      items: [
        { id: "AD-02", name: "All Applications", href: "/applications", icon: FileText },
        { id: "AD-03", name: "Application Details", icon: FileSearch },
        { id: "AD-04", name: "Edit Application", icon: FilePenLine },
        { id: "AD-05", name: "Qualification Management", icon: BadgeCheck },
        { id: "AD-06", name: "Bulk Operations", icon: Layers },
        { id: "AD-07", name: "Ownership Transfer", icon: ArrowRightLeft },
      ],
    },
    {
      title: "Committee",
      items: [{ id: "AD-08", name: "LPSC Assignments", icon: UserCheck }],
    },
    {
      title: "LP Portal",
      items: [{ id: "AD-09", name: "LP Publishing", icon: Send }],
    },
    {
      title: "Reporting",
      items: [
        { id: "AD-10", name: "Reports & Exports", icon: FileBarChart },
        { id: "AD-11", name: "LP Activity Reports", icon: Activity },
      ],
    },
    {
      title: "Administration",
      items: [
        { id: "AD-12", name: "Event Management", href: "/events", icon: CalendarDays },
        { id: "AD-13", name: "Application Assets", icon: FolderOpen },
        { id: "AD-14", name: "Application Support", icon: LifeBuoy },
        { id: "AD-15", name: "Audit History", icon: History },
      ],
    },
  ];

  const renderMenuItem = (item: { id: string; name: string; href?: string; icon?: LucideIcon }) => {
    const Icon = item.icon;
    const active = item.href === "/" ? pathname === "/" : item.href ? pathname.startsWith(item.href) : false;
    const className = cn(
      "group flex min-h-9 items-center rounded-lg px-2.5 py-1.5 text-[13px] font-bold transition-colors",
      isOpen ? "gap-3" : "justify-center",
      active
        ? "bg-blue-600 text-white shadow-sm"
        : item.href
        ? "text-black hover:bg-slate-100"
        : "cursor-default text-black"
    );
    const content = (
      <>
        {Icon && (
          <Icon
            aria-hidden="true"
            className={cn(
              "h-[18px] w-[18px] shrink-0 transition-colors",
              active ? "text-white" : item.href ? "text-slate-500 group-hover:text-slate-800" : "text-slate-400"
            )}
          />
        )}
        <span className={isOpen ? "min-w-0 leading-tight" : "sr-only"}>{item.name}</span>
      </>
    );

    if (item.href) {
      return (
        <Link key={item.id} href={item.href} onClick={() => setIsMobileOpen(false)} className={className} title={!isOpen ? item.name : undefined}>
          {content}
        </Link>
      );
    }

    return (
      <div key={item.id} aria-disabled="true" className={className} title={isOpen ? "Page not available yet" : `${item.name} (not available yet)`}>
        {content}
      </div>
    );
  };

  const sidebarContent = (
    <div className="relative flex h-full flex-col bg-white text-slate-700 border-r border-slate-200/90 shadow-[1px_0_10px_rgba(0,0,0,0.02)]">
      {/* Edge Collapse/Expand Tab Button (Desktop Only) */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="hidden lg:flex absolute -right-3.5 top-1/2 -translate-y-1/2 z-30 h-8 w-6 items-center justify-center rounded-r-md border border-l-0 border-slate-200/90 bg-white text-slate-500 shadow-sm hover:bg-slate-50 hover:text-blue-600 transition-colors cursor-pointer group"
        title={isOpen ? "Collapse Sidebar" : "Expand Sidebar"}
        aria-label={isOpen ? "Collapse Sidebar" : "Expand Sidebar"}
      >
        <ChevronLeft
          className={cn(
            "h-4 w-4 transition-transform duration-200",
            !isOpen && "rotate-180"
          )}
        />
      </button>

      {/* Top Header / Logo */}
      <div className="flex min-h-0 flex-1 flex-col">
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-slate-100 transition-all",
            isOpen ? "justify-start px-5" : "justify-center px-2"
          )}
        >
          <Link href="/" className="flex items-center">
            {isOpen ? (
              <Logo variant="light" className="h-[34px] w-auto" />
            ) : (
              <Image
                src="/images/favicon.ico"
                alt="RAISE Platform"
                width={32}
                height={32}
                priority
                style={{ width: "32px", height: "32px" }}
              />
            )}
          </Link>
        </div>

        {/* Wireframe menu inventory */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
          <nav className="space-y-4">
            {menuGroups.map((group, index) => (
              <section
                key={group.title}
                aria-label={group.title}
                className={cn(!isOpen && index > 0 && "border-t border-slate-100 pt-4")}
              >
                {isOpen && (
                  <h2 className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    {group.title}
                  </h2>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => renderMenuItem(item))}
                </div>
              </section>
            ))}

            {/* Administration Parent Menu */}
            <div>
              <button
                type="button"
                onClick={() => {
                  if (!isOpen) {
                    setIsOpen(true);
                    setIsAdminExpanded(true);
                  } else {
                    setIsAdminExpanded(!isAdminExpanded);
                  }
                }}
                className={cn(
                  "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-bold transition-all cursor-pointer",
                  !isOpen && isAdminActive
                    ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                    : isAdminActive && !isAdminExpanded
                    ? "bg-blue-50 text-blue-600"
                    : isAdminActive
                    ? "text-black hover:bg-slate-100"
                    : "text-black hover:bg-slate-100",
                  !isOpen && "justify-center px-2"
                )}
                title={!isOpen ? "Administration" : undefined}
                aria-expanded={isOpen ? isAdminExpanded : undefined}
              >
                <Shield
                  className={cn(
                    "h-5 w-5 shrink-0 transition-colors",
                    !isOpen && isAdminActive
                      ? "text-white"
                      : isAdminActive
                      ? "text-blue-600"
                      : "text-slate-400 group-hover:text-slate-700"
                  )}
                />
                {isOpen && (
                  <>
                    <span className="flex-1 text-left">Administration</span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200",
                        isAdminExpanded && "rotate-180"
                      )}
                    />
                  </>
                )}
              </button>

              {/* Existing user and role management destinations */}
              {isOpen && isAdminExpanded && (
                <div className="mt-1 space-y-1 pl-4">
                  <Link
                    href="/users"
                    onClick={() => setIsMobileOpen(false)}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-bold transition-all",
                      isUsersActive
                        ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                        : "text-black hover:bg-slate-100"
                    )}
                    title="Users"
                  >
                    <Users
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors",
                        isUsersActive ? "text-white" : "text-slate-400 group-hover:text-slate-700"
                      )}
                    />
                    <span>Users</span>
                  </Link>

                  <Link
                    href="/roles"
                    onClick={() => setIsMobileOpen(false)}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-bold transition-all",
                      isRolesActive
                        ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                        : "text-black hover:bg-slate-100"
                    )}
                    title="Roles"
                  >
                    <ShieldCheck
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors",
                        isRolesActive ? "text-white" : "text-slate-400 group-hover:text-slate-700"
                      )}
                    />
                    <span>Roles</span>
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Mobile Drawer */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 transform bg-white transition-transform duration-300 ease-in-out lg:hidden shadow-2xl",
          isMobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {sidebarContent}
      </div>

      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col shrink-0 transition-all duration-300 ease-in-out relative z-20",
          isOpen ? "w-64" : "w-20"
        )}
      >
        {sidebarContent}
      </aside>
    </>
  );
};

export default Sidebar;
