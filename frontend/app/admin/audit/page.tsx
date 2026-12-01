"use client";

import AdminModulePlaceholder from "@/components/admin/AdminModulePlaceholder";

export default function AdminAuditPage() {
  return (
    <AdminModulePlaceholder
      title="Audit log"
      blurb="Who changed rates, campaigns, payouts, and settings — Control Room Audit log."
      related={[
        { href: "/admin/settings", label: "Platform settings" },
        { href: "/admin/campaigns", label: "Campaigns" },
        { href: "/admin/payouts", label: "Payouts" },
      ]}
    />
  );
}