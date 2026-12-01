import { redirect } from "next/navigation";

// Older bookmarks carried the sign-in token in the portal URL. The token is never used here:
// send the visitor to the clean route, which authenticates with the session cookie.
export default function LegacyFirmUsersTokenRoute() {
  redirect("/gp-application/firm-users");
}
