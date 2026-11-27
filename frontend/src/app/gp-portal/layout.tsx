import React from "react";

// Shared shell for the public GP applicant screens (entry, check email, magic-link access, ...).
// The page background and footer come from the approved GP wireframes.
export default function GPPortalPublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f3f6f8] text-[14px] leading-[1.52] text-[#172a35]">
      <div className="flex-1">{children}</div>
      <footer className="mx-auto flex w-full max-w-[1220px] items-center justify-between px-5 pb-[30px] text-xs text-[#788b93] min-[681px]:px-6 min-[681px]:pb-[50px]">
        <span>RAISE Global · GP Applicant Portal</span>
      </footer>
    </div>
  );
}
