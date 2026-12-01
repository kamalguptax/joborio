"use client";

import AdminModulePlaceholder from "@/components/admin/AdminModulePlaceholder";

export default function AdminSubAdminsPage() {
  return (
    <AdminModulePlaceholder
      title="Sub-admins"
      blurb="Ops roles and access for the Control Room — finance, fraud, partner success."
      related={[
        { href: "/admin/users", label: "Users" },
        { href: "/admin/settings", label: "Platform settings" },
        { href: "/admin/audit", label: "Audit log" },
      ]}
    />
  );
}
