import type { Metadata } from "next";
import GPCheckEmail from "@/components/gp-portal/entry/GPCheckEmail";

export const metadata: Metadata = {
  title: "Check Your Email | RAISE Global",
  description: "Check your inbox for your RAISE GP application access link.",
};

export default function GPCheckEmailPage() {
  return <GPCheckEmail />;
}
