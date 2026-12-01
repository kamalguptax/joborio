"use client";

import AdminModulePlaceholder from "@/components/admin/AdminModulePlaceholder";

export default function AdminReportsPage() {
  return (
    <AdminModulePlaceholder
      title="Reports"
      blurb="Export masters for finance and partners — Control Room Reports."
      related={[
        { href: "/admin/campaign-earnings", label: "Campaign earnings" },
        { href: "/admin/payouts", label: "Payouts" },
        { href: "/admin/activity", label: "Conversions" },
      ]}
    />
  );
}
