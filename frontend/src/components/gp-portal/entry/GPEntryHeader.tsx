import React from "react";
import Logo from "@/components/common/Logo";

export default function GPEntryHeader() {
  return (
    <header className="flex h-[74px] items-center justify-between border-b border-[#e5ecef] bg-white px-5 min-[681px]:px-[clamp(25px,5vw,86px)] min-[901px]:h-[88px]">
      <Logo variant="light" className="h-8 w-auto min-[681px]:h-10" />
    </header>
  );
}
