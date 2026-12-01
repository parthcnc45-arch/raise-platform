import type { ReactNode } from "react";
import GPOverviewSidebar from "@/components/gp-portal/GPOverviewSidebar";

export default function SubmittedLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1329px] min-[63.8125rem]:grid min-[63.8125rem]:grid-cols-[245px_minmax(0,1fr)] min-[63.8125rem]:gap-1 min-[63.8125rem]:px-7">
      <GPOverviewSidebar />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
