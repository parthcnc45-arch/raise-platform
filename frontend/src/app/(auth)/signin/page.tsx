import type { Metadata } from "next";
import Link from "next/link";
import { Check, LockKeyhole, ShieldCheck } from "lucide-react";
import Logo from "@/components/common/Logo";
import SignInForm from "@/components/auth/SignInForm";

export const metadata: Metadata = {
  title: "Log In | RAISE Emerging Manager Database",
  description: "Sign in to RAISE Emerging Manager Database Platform",
};

const BENEFITS = [
  { icon: ShieldCheck, title: "Secure administrator access", text: "Your account protects the RAISE platform and its data." },
  { icon: Check, title: "Manage applications", text: "Review and support emerging manager applications." },
  { icon: LockKeyhole, title: "Private workspace", text: "Sign in with your authorized administrator account." },
];

export default function SignInPage() {
  return (
    <div className="min-h-screen bg-[#f3f6f8] text-[14px] leading-[1.52] text-[#172a35]">
      <header className="flex h-[74px] items-center justify-between border-b border-[#e5ecef] bg-white px-5 min-[681px]:px-[clamp(25px,5vw,86px)] min-[901px]:h-[88px]">
        <div className="flex items-center gap-4">
          <Link href="/" aria-label="RAISE home"><Logo variant="light" className="h-8 w-auto min-[681px]:h-10" /></Link>
          <div aria-hidden="true" className="hidden h-8 w-px bg-[#dbe6e9] min-[681px]:block" />
          <div className="hidden text-[10px] font-semibold uppercase leading-[1.5] tracking-[1.6px] text-[#71818b] min-[681px]:block">
            <div>RAISE Global</div>
            <div>Administrator Portal</div>
          </div>
        </div>
      </header>

      <main className="mx-auto mb-[38px] mt-5 w-full max-w-[1220px] px-3 min-[681px]:mt-[35px] min-[681px]:px-6 min-[901px]:mt-[58px]">
        <div className="mb-3 flex items-center justify-between text-xs text-[#71818b] min-[681px]:mb-[19px]">
          <span>RAISE Portal <span className="font-semibold text-[#304b59]">/ Administrator Sign In</span></span>
        </div>

        <section aria-label="Administrator sign in" className="flex flex-col overflow-hidden rounded-[15px] border border-[#d8e4e8] bg-white shadow-[0_14px_45px_rgba(19,55,70,0.055)] min-[681px]:grid min-[681px]:min-h-[604px] min-[681px]:grid-cols-[40%_60%] min-[901px]:grid-cols-[44%_56%]">
          <div className="relative flex flex-col justify-between overflow-hidden bg-[#eaf4f5] px-[25px] py-7 after:pointer-events-none after:absolute after:-bottom-[217px] after:-right-[220px] after:h-[380px] after:w-[380px] after:rounded-full after:border after:border-[rgba(45,154,183,0.15)] after:shadow-[0_0_0_36px_rgba(255,255,255,0.16),0_0_0_78px_rgba(255,255,255,0.1)] after:content-[''] min-[681px]:px-[26px] min-[681px]:py-[39px] min-[901px]:pb-[45px] min-[901px]:pl-12 min-[901px]:pr-[47px] min-[901px]:pt-[51px]">
            <div className="relative z-[1]">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#cfe3e8] bg-white/70 px-3 py-1 text-[10px] font-bold uppercase tracking-[1.4px] text-[#258399]">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-[#2d9ab7]" />
                RAISE GLOBAL
              </div>
              <h1 className="my-3 max-w-none text-[26px] font-[650] leading-[1.18] tracking-[-1.35px] min-[681px]:my-[19px] min-[681px]:max-w-[375px] min-[681px]:text-[30px] min-[901px]:text-[35px]">
                Emerging Manager<br />
                <span className="text-[#2d9ab7]">Database</span>
              </h1>
              <p className="max-w-none text-sm text-[#516e79] min-[681px]:max-w-[345px]">
                Sign in to manage the RAISE platform and support the emerging manager community.
              </p>
            </div>
            <div className="relative z-[1] mt-[49px] hidden gap-3 min-[681px]:grid">
              {BENEFITS.map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex items-start gap-[13px] rounded-[10px] border border-[#d4e8ec] bg-white px-[14px] py-3 shadow-[0_2px_8px_rgba(19,55,70,0.04)]">
                  <div className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-[8px] bg-[#eaf4f5] text-[#258399]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <strong className="mb-px block text-[13px] font-[650]">{title}</strong>
                    <span className="text-xs text-[#607985]">{text}</span>
                  </div>
                </div>
              ))}
            </div>
            <a href="https://www.raiseglobal.co/" target="_blank" rel="noopener noreferrer" className="relative z-[1] mt-8 inline-block text-sm text-[#258399] underline underline-offset-4 hover:text-[#183656]">Go to RAISE Website</a>
          </div>

          <div className="flex items-center justify-center px-6 py-[29px] min-[681px]:px-[30px] min-[681px]:py-9 min-[901px]:px-[59px] min-[901px]:py-[47px]">
            <SignInForm />
          </div>
        </section>
      </main>
    </div>
  );
}
