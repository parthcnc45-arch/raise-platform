import { redirect } from "next/navigation";

export default async function LegacyMagicLinkPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  redirect(`/gp-application/details/${encodeURIComponent(token)}`);
}
