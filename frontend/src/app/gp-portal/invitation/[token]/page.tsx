import type { Metadata } from "next";
import InvitedFirmAccess from "@/components/gp-portal/entry/InvitedFirmAccess";

export const metadata: Metadata = {
  title: "Firm Invitation | RAISE Global",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function FirmInvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InvitedFirmAccess key={token} token={token} />;
}
