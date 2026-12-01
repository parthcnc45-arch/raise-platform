"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Logo from "@/components/common/Logo";
import { apiClient } from "@/utils/apiClient";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";

export default function SignInForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [apiError, setApiError] = useState("");
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const newErrors: { email?: string; password?: string } = {};
    if (!email.trim()) {
      newErrors.email = "Email is required";
    } else if (!/\S+@\S+\.\S+/.test(email.trim())) {
      newErrors.email = "Please enter a valid email address";
    }
    if (!password) {
      newErrors.password = "Password is required";
    } else if (password.length < 6) {
      newErrors.password = "Password must be at least 6 characters";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");

    if (!validate()) return;

    setLoading(true);
    try {
      const response = await apiClient("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      let data: { token?: string; user?: unknown; message?: string; data?: { token?: string; user?: unknown } } = {};
      try {
        data = await response.json();
      } catch {
        data = { message: `Server error (${response.status})` };
      }

      const token = data.token || data.data?.token;
      if (response.ok && token) {
        localStorage.setItem("token", token);
        if (data.data?.user || data.user) {
          localStorage.setItem("user", JSON.stringify(data.data?.user || data.user));
        }
        router.push("/");
      } else {
        setApiError(data.message || "Invalid email or password");
      }
    } catch {
      setApiError("Network error or server unreachable. Please check backend.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[420px]">
      {/* Mobile-only logo */}
      <div className="lg:hidden mb-8 text-center">
        <Logo variant="light" className="h-8 w-auto mx-auto" />
      </div>

      {/* Header */}
      <div className="mb-8 text-center">
        <div aria-hidden="true" className="mx-auto mb-5 grid size-14 place-items-center rounded-[16px] border border-[#d4e8ec] bg-[#eaf4f5] text-[#258399] shadow-[0_6px_16px_rgba(45,154,183,0.12)]">
          <ShieldCheck className="size-7" strokeWidth={1.6} />
        </div>
        <h1 className="text-[28px] font-[650] leading-[1.2] tracking-[-0.9px] text-slate-900 min-[681px]:text-[30px]">
          Log In
        </h1>
        <p className="mt-2 text-[13px] text-[#667b85]">Sign in to your administrator account.</p>
      </div>

      {/* Alert Error Box */}
      {apiError && (
        <div role="alert" className="mb-6 rounded-[9px] border border-[#f4c6c2] bg-[#fff4f3] px-[17px] py-[13px] text-xs font-semibold text-[#9b2e27] shadow-[0_2px_8px_rgba(0,0,0,0.025)]">
          {apiError}
        </div>
      )}

      {/* Sign-in Form */}
      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <div>
          <Input
            label="Email Address"
            type="email"
            placeholder="admin@raise.org"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            }}
            error={errors.email}
            leftIcon={<Mail className="h-4 w-4" />}
            required
          />
        </div>

        <div>
          <Input
            label="Password"
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            error={errors.password}
            leftIcon={<Lock className="h-4 w-4" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            required
          />
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full shadow-[0_8px_18px_rgba(45,154,183,0.28)]"
            isLoading={loading}
          >
            Sign In
          </Button>
        </div>
      </form>

      {/* GP applicants use a separate email-link portal, not this admin login */}
      <div className="mt-8 rounded-[10px] border border-[#d4e8ec] bg-[#f3f9fb] px-4 py-3.5 text-center text-[13px] text-[#516e79]">
        Applying as a GP?{" "}
        <Link
          href="/gp-portal"
          className="font-semibold text-[#2d9ab7] underline-offset-4 transition-colors hover:text-[#258399] hover:underline"
        >
          Go to the GP Applicant Portal
        </Link>
      </div>
    </div>
  );
}
