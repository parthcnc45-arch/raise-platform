"use client";

import { useEffect, useId, type ReactNode } from "react";
import { createPortal } from "react-dom";

type InfoModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};

// Small help dialog opened from a "(who can see this?)" style link. Closes on Escape, on a click outside,
// or with the X button, and locks page scrolling while it is open.
export default function InfoModal({ open, onClose, title, children }: InfoModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  // Rendered in a portal so the page zoom does not affect the overlay position
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg bg-white p-6 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-3 text-base font-semibold text-[#1F5FBF] hover:text-[#1B365D]"
        >
          X
        </button>

        <h2 id={titleId} className="mb-4 pr-6 text-xl font-medium uppercase text-[#1F5FBF]">
          {title}
        </h2>

        <div className="space-y-4 text-[13px] leading-snug text-slate-800">{children}</div>
      </div>
    </div>,
    document.body
  );
}
