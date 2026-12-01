"use client";

import AdminModulePlaceholder from "@/components/admin/AdminModulePlaceholder";

export default function AdminClientApiPage() {
  return (
    <AdminModulePlaceholder
      title="Client API links"
      blurb="S2S postback, webhook, and pull endpoints for brand conversions — same surface as Control Room Client API links."
      related={[
        { href: "/admin/website-tracking", label: "Tracking links" },
        { href: "/admin/activity", label: "Conversions" },
        { href: "/admin/campaigns", label: "Campaigns" },
      ]}
    />
  );
}
