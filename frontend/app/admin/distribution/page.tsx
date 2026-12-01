"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { adminPath } from "@/lib/adminNav";

/** Distribution → XML feeds (Control Room Business nav). */
export default function AdminDistributionPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace(adminPath("/admin/syndication-feeds"));
  }, [router]);
  return <p className="text-sm text-zinc-400">Opening distribution (XML feeds)…</p>;
}
