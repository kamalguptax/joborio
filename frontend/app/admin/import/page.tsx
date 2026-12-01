"use client";

import AdminModulePlaceholder from "@/components/admin/AdminModulePlaceholder";

export default function AdminImportPage() {
  return (
    <AdminModulePlaceholder
      title="Data import"
      blurb="Match client reports to tracked events, then approve or dispute rows — Control Room Data import."
      related={[
        { href: "/admin/activity", label: "Conversions" },
        { href: "/admin/disputes", label: "Disputes" },
        { href: "/admin/fraud", label: "Fraud queue" },
      ]}
    />
  );
}
