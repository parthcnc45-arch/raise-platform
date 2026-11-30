import type { Metadata } from "next";
import MagicLinkAccess from "@/components/gp-portal/entry/MagicLinkAccess";

export const metadata: Metadata = {
  title: "Magic-Link Access | RAISE Global",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function MagicLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <MagicLinkAccess key={token} token={token} />;
}
