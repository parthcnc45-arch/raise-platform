"use client";

import Link from "next/link";
import { FileText, LayoutDashboard, LogIn, PencilLine, Users } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useGPPortal } from "./GPPortalContext";
import { WIZARD_STEPS } from "./wizardSteps";

const navItems = [
  { name: "Overview", href: "/gp-application/overview", Icon: LayoutDashboard },
  { name: "Application", href: "/gp-application/form", Icon: FileText },
];

const otherActions: { name: string; Icon: typeof Users; href?: string }[] = [
  { name: "Firm users", Icon: Users, href: "/gp-application/firm-users" },
  { name: "Resume / Update", Icon: PencilLine },
  { name: "Returning GP", Icon: LogIn },
];
const card = "rounded-[13px] border border-slate-200 bg-white p-[19px] shadow-sm";
const label = "text-[10px] font-extrabold uppercase tracking-[1.1px] text-slate-500";
const item = "rounded-[7px] px-[11px] py-2.5 text-xs leading-[18px] text-slate-600";

export default function GPOverviewSidebar() {
  const { token } = useGPPortal();
  const pathname = usePathname();
  const stepParam = Number(useSearchParams().get("step"));
  const currentStep = Number.isInteger(stepParam) && stepParam >= 1 && stepParam <= 5 ? stepParam - 1 : 0;

  return (
    <aside aria-label="Applicant workspace menu" className="grid gap-3.5 max-[63.8125rem]:px-4 max-[63.8125rem]:pt-6 sm:max-[63.8125rem]:px-6 md:max-[63.8125rem]:grid-cols-2 min-[63.8125rem]:sticky min-[63.8125rem]:top-[101px] min-[63.8125rem]:mt-8 min-[63.8125rem]:self-start">
      <section className={card}>
        <h2 className="mb-4 text-sm font-bold text-slate-800">Application workspace</h2>
        <ul className="grid gap-1">
          {navItems.map(({ name, href, Icon }) => {
            const active = pathname.startsWith(`/gp-application/${name === "Overview" ? "overview" : "form"}`);
            return (
              <li key={name}>
                <Link
                  href={`${href}/${token}`}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 ${item} transition ${active ? "bg-[#ebf6f8] font-bold text-[#116076]" : "hover:bg-slate-50 hover:text-[#116076]"}`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  {name}
                </Link>
                {name === "Application" && active && (
                  <ol aria-label="Application pages" className="mt-1 grid gap-0.5 border-l border-slate-200 pl-2.5 ml-[11px]">
                    {WIZARD_STEPS.map((step, index) => {
                      const current = index === currentStep;
                      return (
                        <li key={step}>
                          <Link
                            href={`${href}/${token}?step=${index + 1}`}
                            scroll={false}
                            aria-current={current ? "step" : undefined}
                            className={`flex items-center gap-2 rounded-[7px] px-2 py-1.5 text-[11px] leading-4 transition ${current ? "bg-[#ebf6f8] font-bold text-[#116076]" : "text-slate-500 hover:bg-slate-50 hover:text-[#116076]"}`}
                          >
                            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[9px] font-bold ${current ? "border-[#2d9ab7] bg-[#2d9ab7] text-white" : "border-slate-300 text-slate-400"}`}>{index + 1}</span>
                            <span>{step}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <section className={card}>
        <h2 className={`${label} mb-3`}>Other actions</h2>
        <ul className="grid gap-1">
          {otherActions.map(({ name, Icon, href }) => {
            if (!href) {
              return (
                <li key={name} className={`flex items-center gap-2.5 ${item}`}>
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  {name}
                </li>
              );
            }
            const active = pathname.startsWith(href);
            return (
              <li key={name}>
                <Link
                  href={`${href}/${token}`}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 ${item} transition ${active ? "bg-[#ebf6f8] font-bold text-[#116076]" : "hover:bg-slate-50 hover:text-[#116076]"}`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  {name}
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </aside>
  );
}
