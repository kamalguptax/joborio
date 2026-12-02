import type { Metadata } from "next";
import RedirectToPolicies from "./RedirectToPolicies";

export const metadata: Metadata = {
  title: "Payout Policy",
  robots: { index: false },
  alternates: { canonical: "/policies" },
};

export default function PayoutPolicyRedirectPage() {
  return <RedirectToPolicies />;
}
