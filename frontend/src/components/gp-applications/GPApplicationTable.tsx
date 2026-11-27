"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/Table";
import Pagination from "@/components/ui/Pagination";
import Toast from "@/components/ui/Toast";
import ConfirmModal from "@/components/ui/ConfirmModal";
import ViewGPApplicationModal from "./ViewGPApplicationModal";
import EditGPApplicationModal from "./EditGPApplicationModal";
import GPApplicationLinkDetailsModal from "./GPApplicationLinkDetailsModal";
import { apiClient } from "@/utils/apiClient";
import { EVENT_CONTEXT_CHANGE_EVENT, getSelectedEventId } from "@/utils/eventContext";
import {
  Search,
  Eye,
  Link2,
  Copy,
  Edit2,
  Send,
  Trash2,
  ChevronDown,
  CircleAlert,
  Target,
} from "lucide-react";

const ITEMS_PER_PAGE = 10;

const STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "successful", label: "Invitation Sent" },
  { value: "resended", label: "Link Resent" },
  { value: "failed", label: "Delivery Failed" },
];

const LINK_ACCESS_OPTIONS = [
  { value: "accessed", label: "Accessed" },
  { value: "not_accessed", label: "Not Accessed" },
];

export default function GPApplicationTable() {
  // Search text is applied on submit; the two selects apply immediately.
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [accessFilter, setAccessFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [dropdownCoords, setDropdownCoords] = useState<{ top: number; right: number; openUpward: boolean } | null>(null);
  const [activeDropdownApp, setActiveDropdownApp] = useState<any>(null);

  const [applications, setApplications] = useState<any[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [eventRecords, setEventRecords] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // The list is scoped to the event chosen in the header selector.
  const [selectedEventId, setSelectedEventIdState] = useState<string | null>(null);
  const [eventResolved, setEventResolved] = useState(false);

  const [toast, setToast] = useState<{ id: number; message: string; type: "success" | "error" } | null>(null);

  // Modals state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [resendModalOpen, setResendModalOpen] = useState(false);
  const [recordToResend, setRecordToResend] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  const [copyingId, setCopyingId] = useState<string | null>(null);

  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [linkDetailsModalOpen, setLinkDetailsModalOpen] = useState(false);
  const [selectedApplication, setSelectedApplication] = useState<any>(null);

  const showToast = (message: string, type: "success" | "error") => {
    setToast({ id: Date.now(), message, type });
  };

  const closeMenu = () => {
    setOpenDropdown(null);
    setDropdownCoords(null);
    setActiveDropdownApp(null);
  };

  const hasActiveFilters = Boolean(appliedSearch || statusFilter || accessFilter);

  const clearFilters = () => {
    setSearchInput("");
    setAppliedSearch("");
    setStatusFilter("");
    setAccessFilter("");
    setCurrentPage(1);
  };

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAppliedSearch(searchInput.trim());
    setCurrentPage(1);
  };

  const handleToggleDropdown = (app: any, e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const appId = app.id || app._id;
    if (openDropdown === appId) {
      setOpenDropdown(null);
      setDropdownCoords(null);
      setActiveDropdownApp(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 280;

    setDropdownCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      right: window.innerWidth - rect.right,
      openUpward,
    });
    setActiveDropdownApp(app);
    setOpenDropdown(appId);
  };

  const triggerView = (app: any) => {
    setSelectedApplication(app);
    setViewModalOpen(true);
    setOpenDropdown(null);
    setDropdownCoords(null);
    setActiveDropdownApp(null);
  };

  const triggerLinkDetails = (app: any) => {
    setSelectedApplication(app);
    setLinkDetailsModalOpen(true);
    setOpenDropdown(null);
    setDropdownCoords(null);
    setActiveDropdownApp(null);
  };

  const triggerEdit = (app: any) => {
    setSelectedApplication(app);
    setEditModalOpen(true);
    setOpenDropdown(null);
    setDropdownCoords(null);
    setActiveDropdownApp(null);
  };

  const triggerDelete = (id: string) => {
    setRecordToDelete(id);
    setDeleteModalOpen(true);
    setOpenDropdown(null);
    setDropdownCoords(null);
    setActiveDropdownApp(null);
  };

  const confirmDelete = async () => {
    if (!recordToDelete) return;

    setIsDeleting(true);
    try {
      const res = await apiClient(`/gp-applications/${recordToDelete}`, {
        method: "DELETE",
      });
      const result = await res.json();

      if (result.success) {
        showToast(result.message || "Application deleted successfully", "success");
        setRefreshKey((prev) => prev + 1);
      } else {
        showToast(result.message || "Failed to delete application", "error");
      }
    } catch (error) {
      showToast("An error occurred while deleting", "error");
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setRecordToDelete(null);
    }
  };

  const triggerResendMagicLink = (appId: string) => {
    setRecordToResend(appId);
    setResendModalOpen(true);
    setOpenDropdown(null);
    setDropdownCoords(null);
    setActiveDropdownApp(null);
  };

  const confirmResendMagicLink = async () => {
    if (!recordToResend) return;

    setIsResending(true);
    try {
      const res = await apiClient(`/gp-applications/${recordToResend}/resend-magic-link`, {
        method: "POST",
      });
      const data = await res.json();
      if (data?.success) {
        showToast("Magic link resent successfully!", "success");
        setRefreshKey((prev) => prev + 1);
      } else {
        showToast(data?.message || "Failed to send magic link", "error");
      }
    } catch (error) {
      showToast("Error sending magic link", "error");
    } finally {
      setIsResending(false);
      setResendModalOpen(false);
      setRecordToResend(null);
    }
  };

  // Falls back to a hidden textarea when the async clipboard API is unavailable or blocked
  const copyToClipboard = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(area);
        return ok;
      } catch {
        return false;
      }
    }
  };

  // Copies the magic link that was already emailed (the link itself is not changed)
  const copyMagicLink = async (appId: string) => {
    setCopyingId(appId);
    try {
      const res = await apiClient(`/gp-applications/${appId}/magic-link`);
      const data = await res.json();
      const link: string | undefined = data?.data?.magic_link;
      if (data?.success && link) {
        const copied = await copyToClipboard(link);
        showToast(copied ? "Magic link copied to clipboard" : "Could not copy the link. Please try again.", copied ? "success" : "error");
      } else {
        showToast(data?.message || "Failed to get magic link", "error");
      }
    } catch {
      showToast("Error getting magic link", "error");
    } finally {
      setCopyingId(null);
    }
  };

  useEffect(() => {
    const handleCreated = () => setRefreshKey((prev) => prev + 1);
    window.addEventListener("gp-application-created", handleCreated);
    return () => window.removeEventListener("gp-application-created", handleCreated);
  }, []);

  // Follow the event selected in the header
  useEffect(() => {
    setSelectedEventIdState(getSelectedEventId());
    setEventResolved(true);
    const handleSelectionChange = (event: Event) => {
      const eventId = (event as CustomEvent<{ eventId: string }>).detail?.eventId;
      if (eventId) {
        setSelectedEventIdState(eventId);
        setCurrentPage(1);
      }
    };
    window.addEventListener(EVENT_CONTEXT_CHANGE_EVENT, handleSelectionChange);
    return () => window.removeEventListener(EVENT_CONTEXT_CHANGE_EVENT, handleSelectionChange);
  }, []);

  useEffect(() => {
    if (!eventResolved) return;
    let isCurrent = true;

    const fetchApplications = async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const params = new URLSearchParams({ page: String(currentPage), limit: String(ITEMS_PER_PAGE) });
        if (selectedEventId) params.set("eventId", selectedEventId);
        if (appliedSearch) params.set("search", appliedSearch);
        if (statusFilter) params.set("status", statusFilter);
        if (accessFilter) params.set("linkAccess", accessFilter);

        const res = await apiClient(`/gp-applications?${params.toString()}`);
        const result = await res.json();
        if (!isCurrent) return;

        if (result.success) {
          const pages = result.meta?.totalPages || 1;
          if (currentPage > pages) {
            setCurrentPage(pages);
            return;
          }
          setApplications(result.data || []);
          setTotalRecords(result.meta?.totalRecords || 0);
          setTotalPages(pages);
          setEventRecords(result.meta?.eventRecords ?? result.meta?.totalRecords ?? 0);
        } else {
          setLoadError(true);
        }
      } catch (error) {
        console.error("Failed to fetch applications:", error);
        if (isCurrent) setLoadError(true);
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    fetchApplications();
    return () => {
      isCurrent = false;
    };
  }, [eventResolved, selectedEventId, currentPage, appliedSearch, statusFilter, accessFilter, refreshKey]);

  // Close actions dropdown on click outside
  useEffect(() => {
    if (!openDropdown) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (!target.closest(".portal-action-menu") && !target.closest(".action-menu-button")) {
        setOpenDropdown(null);
        setDropdownCoords(null);
        setActiveDropdownApp(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [openDropdown]);

  const getStatusVariant = (status: string): "warning" | "success" | "danger" | "primary" => {
    switch (status?.toLowerCase()) {
      case "pending":
        return "warning";
      case "successful":
        return "success";
      case "failed":
        return "danger";
      case "resended":
        return "primary";
      default:
        return "primary";
    }
  };

  const formatStatus = (status: string): string => {
    switch (status?.toLowerCase()) {
      case "pending":
        return "Pending";
      case "successful":
        return "Invitation Sent";
      case "resended":
        return "Link Resent";
      case "failed":
        return "Delivery Failed";
      default:
        return status || "Pending";
    }
  };

  return (
    <div className="flex flex-1 flex-col space-y-6">
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {/* Confirmation Modals */}
      <ConfirmModal
        isOpen={deleteModalOpen}
        onClose={() => !isDeleting && setDeleteModalOpen(false)}
        onConfirm={confirmDelete}
        title="Delete Application"
        message="Are you sure you want to delete this GP Application? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        isLoading={isDeleting}
        type="danger"
      />

      <ConfirmModal
        isOpen={resendModalOpen}
        onClose={() => !isResending && setResendModalOpen(false)}
        onConfirm={confirmResendMagicLink}
        title="Resend Magic Link"
        message="Are you sure you want to resend the magic verification link to this applicant?"
        confirmText="Resend Link"
        cancelText="Cancel"
        isLoading={isResending}
        type="primary"
      />

      {/* View & Edit Modals */}
      <ViewGPApplicationModal
        isOpen={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        application={selectedApplication}
      />

      <GPApplicationLinkDetailsModal
        isOpen={linkDetailsModalOpen}
        onClose={() => setLinkDetailsModalOpen(false)}
        application={selectedApplication}
      />

      <EditGPApplicationModal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        application={selectedApplication}
        onSuccess={() => setRefreshKey((prev) => prev + 1)}
      />

      {/* Find applications */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Find applications</h2>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
            {totalRecords} matching / {eventRecords} event records
          </span>
        </div>

        <form onSubmit={submitSearch} className="grid grid-cols-1 items-end gap-4 border-b border-slate-100 p-5 md:grid-cols-12">
          <div className="md:col-span-5">
            <Input
              label="Company, applicant, or email"
              name="search"
              placeholder="Search applications..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              label="Invitation status"
              name="status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="">All</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-2">
            <Select
              label="Link access"
              name="linkAccess"
              value={accessFilter}
              onChange={(e) => {
                setAccessFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="">All</option>
              {LINK_ACCESS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </div>
          <div className="flex gap-2 md:col-span-2">
            <Button type="submit" className="flex-1">Search</Button>
            <Button type="button" variant="outline" onClick={clearFilters} disabled={!hasActiveFilters && !searchInput}>
              Clear
            </Button>
          </div>
        </form>

        {/* Table */}
        {loading ? (
          <div className="space-y-3 px-5 py-8" role="status" aria-label="Loading applications">
            <div className="h-3 w-full animate-pulse rounded-full bg-slate-100" />
            <div className="h-3 w-2/3 animate-pulse rounded-full bg-slate-100" />
            <div className="h-3 w-full animate-pulse rounded-full bg-slate-100" />
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center px-6 py-14 text-center" role="alert">
            <CircleAlert className="h-6 w-6 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-900">Unable to load this section</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              Applications could not be loaded from the server. Please try again.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Company</TableHead>
                <TableHead>Primary contact</TableHead>
                <TableHead>Invitation status</TableHead>
                <TableHead>Link access</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {applications.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center gap-1">
                      <Target className="h-6 w-6 text-slate-300" />
                      <p className="mt-2 text-sm font-semibold text-slate-900">No matching applications</p>
                      <p className="text-xs text-slate-500">Try a different event, search, or filter.</p>
                      {hasActiveFilters && (
                        <Button type="button" variant="outline" className="mt-3" onClick={clearFilters}>
                          Clear filters
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                applications.map((app) => {
                  const appId = app.id || app._id;
                  return (
                    <TableRow key={appId}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => triggerView(app)}
                          className="text-left text-sm font-semibold text-[#2d9ab7] hover:underline cursor-pointer"
                        >
                          {app.company}
                        </button>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {typeof app.event === "object" ? app.event?.name : app.event || "-"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm text-slate-900">{app.firstName} {app.lastName}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{app.email}</p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getStatusVariant(app.status)} size="sm">
                          {formatStatus(app.status)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={app.magic_link_accessed ? "success" : "warning"} size="sm">
                          {app.magic_link_accessed ? "Accessed" : "Not Accessed"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <button
                          type="button"
                          onClick={(e) => handleToggleDropdown(app, e)}
                          aria-haspopup="menu"
                          aria-expanded={openDropdown === appId}
                          className="action-menu-button inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                        >
                          Open
                          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                        </button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}

        {!loadError && totalRecords > ITEMS_PER_PAGE && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalRecords={totalRecords}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
          />
        )}
      </section>

      {/* Portal Dropdown Menu */}
      {openDropdown && dropdownCoords && activeDropdownApp && typeof document !== "undefined" && createPortal(
        <div
          style={{
            position: "fixed",
            top: dropdownCoords.openUpward ? undefined : dropdownCoords.top,
            bottom: dropdownCoords.openUpward ? window.innerHeight - dropdownCoords.top : undefined,
            right: dropdownCoords.right,
          }}
          className="portal-action-menu z-50 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl text-left animate-in fade-in zoom-in-95 duration-100"
        >
          <button
            onClick={() => triggerView(activeDropdownApp)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5 text-slate-400" />
            View
          </button>
          <button
            onClick={() => triggerEdit(activeDropdownApp)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Edit2 className="h-3.5 w-3.5 text-slate-400" />
            Edit
          </button>
          <button
            onClick={() => {
              const appId = activeDropdownApp.id || activeDropdownApp._id;
              closeMenu();
              copyMagicLink(appId);
            }}
            disabled={copyingId === (activeDropdownApp.id || activeDropdownApp._id)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5 text-slate-400" />
            Copy link
          </button>
          <button
            onClick={() => triggerLinkDetails(activeDropdownApp)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Link2 className="h-3.5 w-3.5 text-slate-400" />
            Link details
          </button>
          <button
            onClick={() => triggerResendMagicLink(activeDropdownApp.id || activeDropdownApp._id)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-blue-600 hover:bg-blue-50 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            Resend link
          </button>
          <div className="my-1 border-t border-slate-100" />
          <button
            onClick={() => triggerDelete(activeDropdownApp.id || activeDropdownApp._id)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>,
        document.body
      )}
    </div>
  );
}
