"use client";

import Link from "next/link";
import { Check, FileText, LayoutDashboard, LogIn, PencilLine, Users } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { WIZARD_STEPS } from "./wizardSteps";

const navItems = [
  { name: "Overview", href: "/gp-application/overview", Icon: LayoutDashboard },
  { name: "Application", href: "/gp-application/form", Icon: FileText },
];

const otherActions: { name: string; Icon: typeof Users; href?: string }[] = [
  { name: "Firm users", Icon: Users, href: "/gp-application/firm-users" },
  { name: "Resume / Update", Icon: PencilLine, href: "/gp-application/resume" },
  { name: "Returning GP", Icon: LogIn },
];

const card = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const label = "px-2 text-[10px] font-extrabold uppercase tracking-[1.1px] text-slate-400";
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2d9ab7]/20";

// One menu row: an icon tile and the name. The active row gets a teal tint and a left accent bar.
const rowClass = (active: boolean) =>
  `group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] leading-5 transition ${focusRing} ${
    active
      ? "bg-[#ebf6f8] font-semibold text-[#116076] before:absolute before:-left-1 before:top-2 before:bottom-2 before:w-1 before:rounded-full before:bg-[#2d9ab7]"
      : "text-slate-600 hover:bg-slate-50 hover:text-[#116076]"
  }`;

const iconTile = (active: boolean) =>
  `grid h-8 w-8 shrink-0 place-items-center rounded-lg transition ${
    active ? "bg-white text-[#116076] shadow-sm ring-1 ring-[#cfe3e8]" : "bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-[#116076]"
  }`;

export default function GPOverviewSidebar() {
  const pathname = usePathname();
  const stepParam = Number(useSearchParams().get("step"));
  const currentStep = Number.isInteger(stepParam) && stepParam >= 1 && stepParam <= 5 ? stepParam - 1 : 0;

  return (
    <aside aria-label="Applicant workspace menu" className="grid gap-3.5 max-[63.8125rem]:px-4 max-[63.8125rem]:pt-6 sm:max-[63.8125rem]:px-6 md:max-[63.8125rem]:grid-cols-2 min-[63.8125rem]:sticky min-[63.8125rem]:top-[101px] min-[63.8125rem]:mt-8 min-[63.8125rem]:self-start">
      <section className={card}>
        <h2 className="mb-3 px-2 text-sm font-bold text-[#1B365D]">Application workspace</h2>
        <ul className="grid gap-1">
          {navItems.map(({ name, href, Icon }) => {
            const active = pathname.startsWith(`/gp-application/${name === "Overview" ? "overview" : "form"}`);
            return (
              <li key={name}>
                <Link href={href} aria-current={active ? "page" : undefined} className={rowClass(active)}>
                  <span className={iconTile(active)}>
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  {name}
                </Link>
                {name === "Application" && active && (
                  <ol aria-label="Application pages" className="relative ml-[22px] mt-1.5 grid gap-0.5 pb-1 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-slate-200 before:content-['']">
                    {WIZARD_STEPS.map((step, index) => {
                      const current = index === currentStep;
                      const done = index < currentStep;
                      return (
                        <li key={step} className="relative">
                          <Link
                            href={`${href}?step=${index + 1}`}
                            scroll={false}
                            aria-current={current ? "step" : undefined}
                            className={`flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-xs leading-4 transition ${focusRing} ${
                              current ? "bg-[#ebf6f8] font-semibold text-[#116076]" : "text-slate-500 hover:bg-slate-50 hover:text-[#116076]"
                            }`}
                          >
                            <span
                              className={`relative z-[1] flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border text-[10px] font-bold transition ${
                                current
                                  ? "border-[#2d9ab7] bg-[#2d9ab7] text-white shadow-sm"
                                  : done
                                    ? "border-[#2d9ab7] bg-white text-[#2d9ab7]"
                                    : "border-slate-300 bg-white text-slate-400"
                              }`}
                            >
                              {done ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : index + 1}
                            </span>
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
        <h2 className={`${label} mb-2`}>Other actions</h2>
        <ul className="grid gap-1">
          {otherActions.map(({ name, Icon, href }) => {
            if (!href) {
              return (
                <li key={name} className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] leading-5 text-slate-400">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-400">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  {name}
                </li>
              );
            }
            const active = pathname.startsWith(href);
            return (
              <li key={name}>
                <Link href={href} aria-current={active ? "page" : undefined} className={rowClass(active)}>
                  <span className={iconTile(active)}>
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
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
