import type { Metadata } from "next";
import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import PublisherLoginForm from "@/components/auth/PublisherLoginForm";
import GuestOnly from "@/components/auth/GuestOnly";
import { FormSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: "Publisher login",
  description: "Sign in to your Upclift publisher studio.",
};

export default function PublisherLoginPage() {
  return (
    <GuestOnly role="publisher">
    <AuthShell
      title="Publisher login"
      subtitle="Manage your communities, campaigns and commissions."
      topPrompt="New publisher?"
      topLinkLabel="Create an account"
      topLinkHref="/publisher/register"
      roleSwitch={{ mode: "login", current: "publisher" }}
      panelHeading="Run your private creator network."
      panelBody="Create communities, invite creators, track reports, and check your 10–15% pool commission."
    >
      <Suspense fallback={<FormSkeleton />}>
        <PublisherLoginForm />
      </Suspense>
    </AuthShell>
    </GuestOnly>
  );
}
