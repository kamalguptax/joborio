import type { Metadata } from "next";
import AuthShell from "@/components/auth/AuthShell";
import CreatorRegisterForm from "@/components/auth/CreatorRegisterForm";
import GuestOnly from "@/components/auth/GuestOnly";

export const metadata: Metadata = {
  title: "Join as a Creator",
  description:
    "Your audience has value. Share trusted campaigns, track real results, and get paid on Upclift.",
};

export default function CreatorRegisterPage() {
  return (
    <GuestOnly wide fields={5}>
    <AuthShell
      title="Join Upclift as a Creator"
      subtitle="Share trusted campaigns, track real results, and get paid. After signup, wait for admin approval before you can sign in and start activity."
      topPrompt="Already a creator?"
      topLinkLabel="Creator login"
      topLinkHref="/creator/login"
      roleSwitch={{ mode: "signup", current: "creator" }}
      wide
      panelHeading="Your audience has value. Start earning today."
      panelBody="Share trusted campaigns and earn USD on verified clicks and registrations."
    >
      <CreatorRegisterForm />
    </AuthShell>
    </GuestOnly>
  );
}
