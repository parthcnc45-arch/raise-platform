import React from "react";
import Logo from "@/components/common/Logo";

export default function GPEntryHeader() {
  return (
    <header className="flex h-[74px] items-center justify-between border-b border-[#e5ecef] bg-white px-5 min-[681px]:px-[clamp(25px,5vw,86px)] min-[901px]:h-[88px]">
      <div className="flex items-center gap-4">
        <Logo variant="light" className="h-8 w-auto min-[681px]:h-10" />
        <div aria-hidden="true" className="hidden h-8 w-px bg-[#dbe6e9] min-[681px]:block" />
        <div className="hidden text-[10px] font-semibold uppercase leading-[1.5] tracking-[1.6px] text-[#71818b] min-[681px]:block">
          <div>Global Summit</div>
          <div>GP Applicant Portal</div>
        </div>
      </div>
    </header>
  );
}
