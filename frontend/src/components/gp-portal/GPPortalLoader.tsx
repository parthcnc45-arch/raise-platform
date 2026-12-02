import React from "react";

interface GPPortalLoaderProps {
  label?: string;
  ariaLabel?: string;
  className?: string;
}

/**
 * Centered loading indicator shared across GP Portal routes and cards.
 */
export default function GPPortalLoader({
  label,
  ariaLabel = "Loading",
  className = "min-h-[45vh]",
}: GPPortalLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label || ariaLabel}
      className={`flex w-full flex-col items-center justify-center gap-3 px-4 py-10 text-center ${className}`}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d4e8ec] bg-[#ebf6f8] shadow-sm">
        <div className="h-6 w-6 animate-spin rounded-full border-[2.5px] border-[#2d9ab7] border-t-transparent" />
      </div>
      {label ? <p className="text-xs font-medium text-slate-500">{label}</p> : null}
    </div>
  );
}
